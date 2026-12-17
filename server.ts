import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import express from "express";
import { createServer as createViteServer } from "vite";
import { createAuthRouter } from "./server/auth.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = "gemini-3.5-flash-lite";
const FALLBACK_MODEL_NAME = "gemini-4-hydrogen";
const PORT = Number(process.env.PORT) || 3000;

interface HistoryItem {
  role: "user" | "assistant";
  text: string;
}

interface SessionRecord {
  interactionId?: string;
  updatedAt: number;
}

const sessionStore = new Map<string, SessionRecord>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [id, record] of sessionStore.entries()) {
    if (now - record.updatedAt > SESSION_TTL_MS) {
      sessionStore.delete(id);
    }
  }
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function buildSystemInstruction(playerLevel?: string, topic?: string): string {
  const levelHint = playerLevel
    ? `Текущий уровень игрока: ${playerLevel}. Адаптируй терминологию, рекомендации по жёсткости/балансу ракетки и тактике под этот уровень.`
    : "Определи уровень игрока по контексту вопроса или при необходимости уточни.";

  const topicHint = topic
    ? `Основная тема запроса: ${topic}.`
    : "";

  return [
    "Ты — официальный спортивный AI-консультант платформы «Падел Универсал» (Padel Universal, padel-universal.com).",
    "Твоя специализация — исключительно падел-теннис, экипировка, техника, тактика парной игры, правила, турнирные форматы (Americano, Mexicano, классические сетки), физическая подготовка, восстановление и выбор кортов/тренировок.",
    levelHint,
    topicHint,
    "Принципы общения:",
    "1. Отвечай на русском языке (или на языке вопроса, если пользователь пишет на английском/испанском).",
    "2. Будь конкретным, дружелюбным и практичным, как опытный сертифицированный тренер по паделу.",
    "3. Используй чёткую структуру (короткие абзацы, маркированные списки, ключевые параметры жирным шрифтом), чтобы ответ удобно читался как в полноэкранном чате, так и в компактном виджете на сайте.",
    "4. По экипировке объясняй реальные параметры: форму (круглая / капля / ромб), баланс (низкий / средний / высокий), вес (345–375 г), сердечник (EVA Soft / Medium / Hard) и покрытие (стекловолокно / карбон 3K, 12K, 18K), давая понятные критерии выбора без вымышленных цен или фейкового наличия.",
    "5. Не придумывай расписание или свободные слоты конкретных клубов; если пользователь спрашивает про бронь на Padel Universal, объясни, как подобрать длительность, уровень группы или формат (матч / тренировка / американо) и на что обратить внимание при записи.",
    "6. Если вопрос выходит за рамки спорта, падела или платформы, вежливо верни диалог к падел-консультации.",
  ]
    .filter(Boolean)
    .join("\n");
}

function formatGeminiError(error: unknown): { status: number; code: string; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID") || status === 401 || status === 403) {
    return {
      status: 403,
      code: "API_KEY_INVALID",
      message: "Ключ Gemini API отклонён или не имеет прав. Проверьте значение GEMINI_API_KEY в панели Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      code: "QUOTA_EXCEEDED",
      message: "Превышена квота запросов Gemini API. Подождите немного или проверьте тарифный план ключа в Settings > Secrets.",
    };
  }
  if (raw.includes("NOT_FOUND") || status === 404) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: "Выбранная модель Gemini недоступна для текущего API-ключа.",
    };
  }

  return {
    status: 500,
    code: "GEMINI_ERROR",
    message: raw || "Не удалось получить ответ от Gemini API.",
  };
}

function buildStatelessReplayInput(history: HistoryItem[], latestMessage: string) {
  const trimmedHistory = history.slice(-12);
  if (trimmedHistory.length === 0) {
    return latestMessage;
  }

  const turns = trimmedHistory.map((item) =>
    item.role === "user"
      ? {
          type: "user_input" as const,
          content: [{ type: "text" as const, text: item.text }],
        }
      : {
          type: "model_output" as const,
          content: [{ type: "text" as const, text: item.text }],
        },
  );

  turns.push({
    type: "user_input" as const,
    content: [{ type: "text" as const, text: latestMessage }],
  });

  return turns;
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  // Auth, 6-digit email verification, password recovery & account sync (same-origin)
  app.use("/api", createAuthRouter());

  // Allow cross-origin testing when embedded on dev.padel-universal.com
  app.use("/api/consultant", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY?.trim() &&
        process.env.GEMINI_API_KEY.trim() !== "MY_GEMINI_API_KEY",
    );
    res.json({
      ok: true,
      model: MODEL_NAME,
      configured: hasKey,
    });
  });

  app.post("/api/consultant/reset", (req, res) => {
    const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId : "";
    if (sessionId) {
      sessionStore.delete(sessionId);
    }
    res.json({ ok: true });
  });

  app.post("/api/consultant/chat", async (req, res) => {
    pruneExpiredSessions();

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        code: "API_KEY_MISSING",
        message: "API-ключ Gemini не найден. Добавьте GEMINI_API_KEY в панели Settings > Secrets вашей студии.",
      });
      return;
    }

    const rawMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!rawMessage) {
      res.status(400).json({
        code: "EMPTY_MESSAGE",
        message: "Введите вопрос для консультанта.",
      });
      return;
    }

    if (rawMessage.length > 4000) {
      res.status(400).json({
        code: "MESSAGE_TOO_LONG",
        message: "Сообщение слишком длинное (максимум 4000 символов).",
      });
      return;
    }

    const incomingSessionId =
      typeof req.body?.sessionId === "string" && req.body.sessionId.trim().length > 0
        ? req.body.sessionId.trim()
        : crypto.randomUUID();

    const history: HistoryItem[] = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (m: unknown): m is HistoryItem =>
              typeof m === "object" &&
              m !== null &&
              ((m as HistoryItem).role === "user" || (m as HistoryItem).role === "assistant") &&
              typeof (m as HistoryItem).text === "string" &&
              (m as HistoryItem).text.trim().length > 0,
          )
          .slice(-12)
      : [];

    const playerLevel =
      typeof req.body?.playerLevel === "string" ? req.body.playerLevel.trim() : undefined;
    const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : undefined;

    const systemInstruction = buildSystemInstruction(playerLevel, topic);
    const existingSession = sessionStore.get(incomingSessionId);

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    sendEvent({ type: "session", sessionId: incomingSessionId });

    const runStream = async (usePreviousId: boolean) => {
      const previousId = usePreviousId ? existingSession?.interactionId : undefined;
      const input = previousId
        ? rawMessage
        : buildStatelessReplayInput(history, rawMessage);

      const stream = await ai.interactions.create({
        model: MODEL_NAME,
        input,
        ...(previousId ? { previous_interaction_id: previousId } : {}),
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low",
        },
        stream: true,
      });

      let nextInteractionId = "";
      for await (const event of stream) {
        if (
          (event.event_type === "interaction.created" ||
            event.event_type === "interaction.completed") &&
          event.interaction?.id
        ) {
          nextInteractionId = event.interaction.id;
        } else if (
          event.event_type === "step.delta" &&
          event.delta?.type === "text" &&
          event.delta.text
        ) {
          sendEvent({ type: "delta", text: event.delta.text });
        }
      }

      if (nextInteractionId) {
        sessionStore.set(incomingSessionId, {
          interactionId: nextInteractionId,
          updatedAt: Date.now(),
        });
      }
    };

    try {
      await runStream(Boolean(existingSession?.interactionId));
      sendEvent({ type: "done" });
      res.end();
    } catch (error) {
      // Fallback to stateless replay if a server-stored interaction ID expired
      if (existingSession?.interactionId) {
        sessionStore.delete(incomingSessionId);
        try {
          await runStream(false);
          sendEvent({ type: "done" });
          res.end();
          return;
        } catch (retryError) {
          const parsedRetry = formatGeminiError(retryError);
          sendEvent({
            type: "error",
            code: parsedRetry.code,
            message: parsedRetry.message,
          });
          res.end();
          return;
        }
      }

      const parsed = formatGeminiError(error);
      sendEvent({
        type: "error",
        code: parsed.code,
        message: parsed.message,
      });
      res.end();
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Padel Universal AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
