import type { ChatMessage, ConsultantTopic, PlayerLevel, StreamCallbacks } from "../types/chat";

export interface HealthResponse {
  ok: boolean;
  model: string;
  configured: boolean;
}

export async function checkConsultantHealth(): Promise<HealthResponse> {
  const res = await fetch("/api/health");
  if (!res.ok) {
    throw new Error("Не удалось проверить состояние сервера.");
  }
  return res.json();
}

export async function resetConsultantSession(sessionId: string): Promise<void> {
  if (!sessionId) return;
  await fetch("/api/consultant/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
}

export async function streamConsultantMessage(
  params: {
    sessionId: string;
    message: string;
    history: ChatMessage[];
    playerLevel: PlayerLevel;
    topic: ConsultantTopic;
    signal?: AbortSignal;
  },
  callbacks: StreamCallbacks,
): Promise<void> {
  const response = await fetch("/api/consultant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: params.signal,
    body: JSON.stringify({
      sessionId: params.sessionId,
      message: params.message,
      playerLevel: params.playerLevel,
      topic: params.topic,
      history: params.history
        .filter((item) => !item.isError && item.text.trim().length > 0)
        .slice(-10)
        .map((item) => ({
          role: item.role,
          text: item.text,
        })),
    }),
  });

  if (!response.ok) {
    let errorMessage = "Сервер вернул ошибку при обращении к консультанту.";
    let errorCode: string | undefined;
    try {
      const data = await response.json();
      if (data?.message) errorMessage = data.message;
      if (data?.code) errorCode = data.code;
    } catch {
      // ignore non-JSON body
    }
    callbacks.onError(errorMessage, errorCode);
    return;
  }

  if (!response.body) {
    callbacks.onError("Поток ответа от сервера недоступен.");
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let receivedDone = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";

    for (const chunk of chunks) {
      const lines = chunk.split("\n");
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const jsonPayload = line.slice(6).trim();
        if (!jsonPayload) continue;

        try {
          const event = JSON.parse(jsonPayload) as {
            type?: string;
            sessionId?: string;
            text?: string;
            message?: string;
            code?: string;
          };

          if (event.type === "session" && event.sessionId) {
            callbacks.onSession(event.sessionId);
          } else if (event.type === "delta" && typeof event.text === "string") {
            callbacks.onDelta(event.text);
          } else if (event.type === "error") {
            receivedDone = true;
            callbacks.onError(
              event.message || "Ошибка генерации ответа Gemini.",
              event.code,
            );
            return;
          } else if (event.type === "done") {
            receivedDone = true;
            callbacks.onDone();
            return;
          }
        } catch {
          // ignore malformed partial frames
        }
      }
    }
  }

  if (!receivedDone) {
    callbacks.onDone();
  }
}
