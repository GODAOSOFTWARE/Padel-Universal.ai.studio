import crypto from "node:crypto";

export type PhoneChannel = "telegram" | "flashcall" | "sms";

export class PhoneProviderNotConfiguredError extends Error {
  readonly code = "PHONE_PROVIDER_NOT_CONFIGURED";
  constructor(message: string) {
    super(message);
    this.name = "PhoneProviderNotConfiguredError";
  }
}

export interface PhoneProviderCapabilities {
  telegramConfigured: boolean;
  telegramBotUsername: string | null;
  flashcallConfigured: boolean;
  smsConfigured: boolean;
}

export function normalizePhoneNumber(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  // Normalize Russian 8XXXXXXXXXX / 9XXXXXXXXX to 7XXXXXXXXXX
  if (digits.length === 11 && digits.startsWith("8")) {
    digits = `7${digits.slice(1)}`;
  } else if (digits.length === 10 && digits.startsWith("9")) {
    digits = `7${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) return null;
  return `+${digits}`;
}

export function getPhoneProviderCapabilities(): PhoneProviderCapabilities {
  const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const tgUser = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  const ucallerOk = Boolean(
    process.env.UCALLER_SERVICE_ID?.trim() &&
      process.env.UCALLER_SECRET_KEY?.trim(),
  );
  const smsRuOk = Boolean(process.env.SMS_RU_API_ID?.trim());

  return {
    telegramConfigured: Boolean(tgToken && tgUser),
    telegramBotUsername: tgUser || null,
    flashcallConfigured: ucallerOk || smsRuOk,
    smsConfigured: smsRuOk,
  };
}

export function generateFourDigitPin(): string {
  return String(crypto.randomInt(1000, 10000));
}

export async function dispatchFlashCall(params: {
  phone: string;
  pin: string;
}): Promise<{ finalPin: string; maskedCaller?: string }> {
  const ucallerService = process.env.UCALLER_SERVICE_ID?.trim();
  const ucallerSecret = process.env.UCALLER_SECRET_KEY?.trim();

  if (ucallerService && ucallerSecret) {
    const cleanDigits = params.phone.replace(/\D/g, "");
    const response = await fetch("https://api.ucaller.ru/v1.0/initCall", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ucallerSecret}.${ucallerService}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phone: cleanDigits,
        code: params.pin,
        client: "padel-universal",
      }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await response.json().catch(() => ({}))) as {
      status?: boolean;
      code?: string | number;
      error?: string;
    };
    if (!response.ok || data.status === false) {
      throw new Error(
        data.error || `Ошибка uCaller FlashCall (${response.status}).`,
      );
    }
    const returnedCode =
      data.code !== undefined ? String(data.code).slice(-4) : params.pin;
    return { finalPin: /^\d{4}$/.test(returnedCode) ? returnedCode : params.pin };
  }

  const smsRuKey = process.env.SMS_RU_API_ID?.trim();
  if (smsRuKey) {
    const cleanDigits = params.phone.replace(/\D/g, "");
    const url = new URL("https://sms.ru/code/call");
    url.searchParams.set("phone", cleanDigits);
    url.searchParams.set("api_id", smsRuKey);

    const response = await fetch(url.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(8000),
    });
    const data = (await response.json().catch(() => ({}))) as {
      status?: string;
      code?: string | number;
      status_text?: string;
    };
    if (!response.ok || data.status !== "OK" || !data.code) {
      throw new Error(
        data.status_text || `Ошибка звонка SMS.ru (${response.status}).`,
      );
    }
    const returnedCode = String(data.code).slice(-4);
    if (!/^\d{4}$/.test(returnedCode)) {
      throw new Error("Шлюз звонков не вернул 4-значный код.");
    }
    return { finalPin: returnedCode };
  }

  throw new PhoneProviderNotConfiguredError(
    "Звонки (FlashCall) требуют платный баланс телеком-провайдера (uCaller или SMS.ru). Добавьте UCALLER_SERVICE_ID + UCALLER_SECRET_KEY или SMS_RU_API_ID в Settings → Secrets, либо используйте бесплатный вариант через Telegram-бота.",
  );
}

export async function dispatchSmsPin(params: {
  phone: string;
  pin: string;
}): Promise<void> {
  const smsRuKey = process.env.SMS_RU_API_ID?.trim();
  if (smsRuKey) {
    const cleanDigits = params.phone.replace(/\D/g, "");
    const url = new URL("https://sms.ru/sms/send");
    url.searchParams.set("api_id", smsRuKey);
    url.searchParams.set("to", cleanDigits);
    url.searchParams.set(
      "msg",
      `Код входа Падел Универсал: ${params.pin}. Никому не сообщайте код.`,
    );
    url.searchParams.set("json", "1");

    const response = await fetch(url.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(8000),
    });
    const data = (await response.json().catch(() => ({}))) as {
      status?: string;
      status_text?: string;
    };
    if (!response.ok || data.status !== "OK") {
      throw new Error(
        data.status_text || `Ошибка отправки SMS (${response.status}).`,
      );
    }
    return;
  }

  throw new PhoneProviderNotConfiguredError(
    "Отправка SMS платная у операторов связи. Чтобы отправлять SMS, добавьте SMS_RU_API_ID в Settings → Secrets, либо выберите бесплатное подтверждение номера через Telegram-бота (0 ₽).",
  );
}

// --- Бесплатная проверка номера и доставка 4-значного кода через Telegram Bot (0 ₽) ---

interface PendingTelegramVerification {
  token: string;
  normalizedPhone: string;
  pin: string;
  createdAt: number;
  expiresAt: number;
  dispatchedToChat: boolean;
}

const pendingTgByToken = new Map<string, PendingTelegramVerification>();
let tgPollingStarted = false;
let tgUpdateOffset = 0;

export function registerTelegramPhoneChallenge(params: {
  normalizedPhone: string;
  pin: string;
}): { botUrl: string } {
  const caps = getPhoneProviderCapabilities();
  if (!caps.telegramConfigured || !caps.telegramBotUsername) {
    throw new PhoneProviderNotConfiguredError(
      "Для бесплатного подтверждения номера (0 ₽) создайте бота у @BotFather в Telegram и добавьте TELEGRAM_BOT_TOKEN и TELEGRAM_BOT_USERNAME в Settings → Secrets.",
    );
  }

  const now = Date.now();
  for (const [k, v] of pendingTgByToken.entries()) {
    if (v.expiresAt <= now) pendingTgByToken.delete(k);
  }

  const token = crypto.randomBytes(12).toString("hex");
  pendingTgByToken.set(token, {
    token,
    normalizedPhone: params.normalizedPhone,
    pin: params.pin,
    createdAt: now,
    expiresAt: now + 10 * 60 * 1000,
    dispatchedToChat: false,
  });

  startTelegramPolling();
  return {
    botUrl: `https://t.me/${caps.telegramBotUsername}?start=${token}`,
  };
}

const chatPendingToken = new Map<number, string>();

async function callTelegramApi(
  botToken: string,
  method: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  return res.json().catch(() => null);
}

async function processTelegramUpdate(botToken: string, update: Record<string, unknown>) {
  const msg = update.message as
    | {
        chat?: { id?: number; type?: string };
        from?: { id?: number };
        text?: string;
        contact?: { phone_number?: string; user_id?: number };
      }
    | undefined;
  if (!msg || msg.chat?.type !== "private" || !msg.chat.id || !msg.from?.id) {
    return;
  }

  const chatId = msg.chat.id;
  const fromId = msg.from.id;

  if (typeof msg.text === "string" && msg.text.startsWith("/start")) {
    const startToken = msg.text.split(/\s+/)[1]?.trim() ?? "";
    const pending = startToken ? pendingTgByToken.get(startToken) : undefined;
    if (!pending || pending.expiresAt <= Date.now()) {
      await callTelegramApi(botToken, "sendMessage", {
        chat_id: chatId,
        text: "Сессия подтверждения не найдена или истекла. Запросите код заново на сайте Падел Универсал.",
      });
      return;
    }

    chatPendingToken.set(chatId, startToken);
    await callTelegramApi(botToken, "sendMessage", {
      chat_id: chatId,
      text: `Чтобы получить 4-значный код входа для номера ${pending.normalizedPhone}, нажмите кнопку «Подтвердить мой номер» ниже.`,
      reply_markup: {
        keyboard: [
          [{ text: "📱 Подтвердить мой номер", request_contact: true }],
        ],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    });
    return;
  }

  if (msg.contact) {
    // Critical check: reject forwarded contacts that do not belong to the sender
    if (msg.contact.user_id !== fromId) {
      await callTelegramApi(botToken, "sendMessage", {
        chat_id: chatId,
        text: "Нужно отправить собственный номер через кнопку «Подтвердить мой номер», а не чужой контакт.",
      });
      return;
    }

    const token = chatPendingToken.get(chatId);
    const pending = token ? pendingTgByToken.get(token) : undefined;
    if (!pending || pending.expiresAt <= Date.now()) {
      await callTelegramApi(botToken, "sendMessage", {
        chat_id: chatId,
        text: "Запрос устарел. Запросите код на сайте ещё раз.",
        reply_markup: { remove_keyboard: true },
      });
      return;
    }

    const contactPhone = normalizePhoneNumber(msg.contact.phone_number);
    if (!contactPhone || contactPhone !== pending.normalizedPhone) {
      await callTelegramApi(botToken, "sendMessage", {
        chat_id: chatId,
        text: `Номер в Telegram (${contactPhone ?? "неизвестен"}) не совпадает с указанным на сайте (${pending.normalizedPhone}). Проверьте номер на сайте.`,
        reply_markup: { remove_keyboard: true },
      });
      return;
    }

    pending.dispatchedToChat = true;
    chatPendingToken.delete(chatId);
    await callTelegramApi(botToken, "sendMessage", {
      chat_id: chatId,
      text: `Ваш 4-значный код для входа в Падел Универсал: ${pending.pin}\n\nВведите его на сайте. Код действует 10 минут.`,
      reply_markup: { remove_keyboard: true },
    });
  }
}

export function startTelegramPolling() {
  if (tgPollingStarted) return;
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) return;
  tgPollingStarted = true;

  const pollLoop = async () => {
    while (tgPollingStarted) {
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${botToken}/getUpdates?timeout=20&offset=${tgUpdateOffset}`,
          { signal: AbortSignal.timeout(25000) },
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          result?: Array<{ update_id: number } & Record<string, unknown>>;
        } | null;

        if (data?.ok && Array.isArray(data.result)) {
          for (const upd of data.result) {
            tgUpdateOffset = Math.max(tgUpdateOffset, upd.update_id + 1);
            await processTelegramUpdate(botToken, upd);
          }
        }
      } catch {
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  };

  void pollLoop();
}
