import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import {
  EmailNotConfiguredError,
  getEmailDeliveryStatus,
  sendVerificationCodeEmail,
  type OtpPurpose,
} from "./mailer.js";
import {
  PhoneProviderNotConfiguredError,
  dispatchFlashCall,
  dispatchSmsPin,
  generateFourDigitPin,
  getPhoneProviderCapabilities,
  normalizePhoneNumber,
  registerTelegramPhoneChallenge,
  startTelegramPolling,
  type PhoneChannel,
} from "./phoneProvider.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "..", ".data");
const STORE_PATH = path.resolve(DATA_DIR, "padel-auth.json");

const OTP_HMAC_KEY =
  process.env.AUTH_SESSION_SECRET?.trim() ||
  crypto.randomBytes(32).toString("hex");

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const SESSION_COOKIE_NAME = "padel_session";

interface StoredUser {
  id: string;
  email: string | null;
  normalizedEmail: string | null;
  phone?: string | null;
  normalizedPhone?: string | null;
  displayName: string;
  passwordHash: string | null;
  emailVerified: boolean;
  phoneVerified?: boolean;
  tokenVersion: number;
  createdAt: string;
  updatedAt: string;
  characterProfile?: Record<string, unknown>;
  chatThreads?: unknown[];
}

interface StoredChallenge {
  id: string;
  normalizedEmail: string;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: number;
  lastSentAt: number;
  consumed: boolean;
}

interface StoredPhoneChallenge {
  id: string;
  normalizedPhone: string;
  channel: PhoneChannel;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: number;
  lastSentAt: number;
  consumed: boolean;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  tokenVersion: number;
  createdAt: number;
  expiresAt: number;
}

interface AuthStoreData {
  users: Record<string, StoredUser>;
  challenges: Record<string, StoredChallenge>;
  phoneChallenges: Record<string, StoredPhoneChallenge>;
  sessions: Record<string, StoredSession>;
}

export interface SafeUser {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  hasPassword: boolean;
  createdAt: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authTokenHash?: string;
  authViaCookie?: boolean;
}

const rateBuckets = new Map<string, number[]>();

function loadStore(): AuthStoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      return {
        users: parsed.users && typeof parsed.users === "object" ? parsed.users : {},
        challenges:
          parsed.challenges && typeof parsed.challenges === "object"
            ? parsed.challenges
            : {},
        phoneChallenges:
          parsed.phoneChallenges && typeof parsed.phoneChallenges === "object"
            ? parsed.phoneChallenges
            : {},
        sessions:
          parsed.sessions && typeof parsed.sessions === "object"
            ? parsed.sessions
            : {},
      };
    }
  } catch {
    // Fall back to empty store if unreadable
  }
  return { users: {}, challenges: {}, phoneChallenges: {}, sessions: {} };
}

let store: AuthStoreData = loadStore();

function pruneStore() {
  const now = Date.now();
  let changed = false;

  for (const [id, ch] of Object.entries(store.challenges)) {
    if (ch.consumed || ch.expiresAt <= now) {
      delete store.challenges[id];
      changed = true;
    }
  }

  for (const [id, pch] of Object.entries(store.phoneChallenges)) {
    if (pch.consumed || pch.expiresAt <= now) {
      delete store.phoneChallenges[id];
      changed = true;
    }
  }

  for (const [tokenHash, sess] of Object.entries(store.sessions)) {
    const user = store.users[sess.userId];
    if (!user || sess.expiresAt <= now || sess.tokenVersion !== user.tokenVersion) {
      delete store.sessions[tokenHash];
      changed = true;
    }
  }

  if (changed) {
    persistStore();
  }
}

function persistStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Keep operating in-memory if filesystem write is restricted
  }
}

function normalizeAndValidateEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return null;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  return emailRegex.test(trimmed) ? trimmed : null;
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  if (raw.length < 8 || raw.length > 128) return null;
  return raw;
}

function validateSixDigitCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\s+/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

function validateFourDigitPin(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\s+/g, "");
  return /^\d{4}$/.test(digits) ? digits : null;
}

function sanitizeDisplayName(raw: unknown, email: string): string {
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim().slice(0, 36);
  }
  const prefix = email.split("@")[0] || "Игрок";
  return prefix.slice(0, 28);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const expected = Buffer.from(keyHex, "hex");
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtpCode(challengeId: string, code: string): string {
  return crypto
    .createHmac("sha256", OTP_HMAC_KEY)
    .update(`${challengeId}:${code}`)
    .digest("hex");
}

function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function findUserByEmail(normalizedEmail: string): StoredUser | undefined {
  return Object.values(store.users).find(
    (u) => u.normalizedEmail && u.normalizedEmail === normalizedEmail,
  );
}

function findUserByPhone(normalizedPhone: string): StoredUser | undefined {
  return Object.values(store.users).find(
    (u) => u.normalizedPhone && u.normalizedPhone === normalizedPhone,
  );
}

function toSafeUser(user: StoredUser): SafeUser {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone ?? null,
    displayName: user.displayName,
    emailVerified: user.emailVerified,
    phoneVerified: Boolean(user.phoneVerified),
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt,
  };
}

function checkRateLimit(bucketKey: string, limit: number): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(bucketKey) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS,
  );
  if (timestamps.length >= limit) {
    rateBuckets.set(bucketKey, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);
  return true;
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string" && proto.split(",")[0].trim() === "https") {
    return true;
  }
  return Boolean(req.secure);
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    "HttpOnly",
    "Path=/",
    `Max-Age=${maxAge}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push("SameSite=None", "Secure", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(req: Request, res: Response) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "HttpOnly",
    "Path=/",
    "Max-Age=0",
  ];
  if (isHttpsRequest(req)) {
    parts.push("SameSite=None", "Secure", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function createSessionForUser(req: Request, res: Response, user: StoredUser): string {
  pruneStore();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();

  store.sessions[tokenHash] = {
    tokenHash,
    userId: user.id,
    tokenVersion: user.tokenVersion,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  persistStore();
  setSessionCookie(req, res, rawToken);
  return rawToken;
}

function verifyCsrfIfCookieAuth(req: AuthenticatedRequest): boolean {
  if (!req.authViaCookie) return true;
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return true;
  }
  if (req.headers["x-requested-with"] === "PadelUniversal") {
    return true;
  }
  const originHeader = req.headers.origin;
  const hostHeader = req.headers["x-forwarded-host"] || req.headers.host;
  if (typeof originHeader === "string" && typeof hostHeader === "string") {
    try {
      const originHost = new URL(originHeader).host;
      return originHost === hostHeader.split(",")[0].trim();
    } catch {
      return false;
    }
  }
  return false;
}

function resolveAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  pruneStore();
  const authHeader = req.headers.authorization;
  let rawToken: string | null = null;
  let viaCookie = false;

  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    rawToken = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req);
    if (cookies[SESSION_COOKIE_NAME]) {
      rawToken = cookies[SESSION_COOKIE_NAME];
      viaCookie = true;
    }
  }

  if (!rawToken) {
    next();
    return;
  }

  const tokenHash = hashSessionToken(rawToken);
  const session = store.sessions[tokenHash];
  if (!session || session.expiresAt <= Date.now()) {
    if (session) {
      delete store.sessions[tokenHash];
      persistStore();
    }
    next();
    return;
  }

  const user = store.users[session.userId];
  if (!user || user.tokenVersion !== session.tokenVersion) {
    delete store.sessions[tokenHash];
    persistStore();
    next();
    return;
  }

  req.authUser = user;
  req.authTokenHash = tokenHash;
  req.authViaCookie = viaCookie;
  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({
      code: "UNAUTHORIZED",
      message: "Войдите в аккаунт, чтобы выполнить это действие.",
    });
    return;
  }
  if (!verifyCsrfIfCookieAuth(req)) {
    res.status(403).json({
      code: "CSRF_REJECTED",
      message: "Запрос отклонён проверкой безопасности источника.",
    });
    return;
  }
  next();
}

function getActiveChallenge(
  normalizedEmail: string,
  purpose: OtpPurpose,
): StoredChallenge | undefined {
  const now = Date.now();
  return Object.values(store.challenges)
    .filter(
      (c) =>
        c.normalizedEmail === normalizedEmail &&
        c.purpose === purpose &&
        !c.consumed &&
        c.expiresAt > now,
    )
    .sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
}

async function issueAndSendOtp(params: {
  normalizedEmail: string;
  purpose: OtpPurpose;
  displayName?: string;
}): Promise<{ cooldownRemaining?: number }> {
  const existing = getActiveChallenge(params.normalizedEmail, params.purpose);
  const now = Date.now();

  if (existing) {
    const elapsed = now - existing.lastSentAt;
    if (elapsed < RESEND_COOLDOWN_MS) {
      return {
        cooldownRemaining: Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000),
      };
    }
    existing.consumed = true;
  }

  const challengeId = crypto.randomUUID();
  const code = generateSixDigitCode();
  const codeHash = hashOtpCode(challengeId, code);

  await sendVerificationCodeEmail({
    to: params.normalizedEmail,
    code,
    purpose: params.purpose,
    displayName: params.displayName,
  });

  store.challenges[challengeId] = {
    id: challengeId,
    normalizedEmail: params.normalizedEmail,
    purpose: params.purpose,
    codeHash,
    attempts: 0,
    maxAttempts: MAX_OTP_ATTEMPTS,
    expiresAt: now + OTP_TTL_MS,
    lastSentAt: now,
    consumed: false,
  };
  persistStore();

  return {};
}

function verifyOtpChallenge(
  normalizedEmail: string,
  purpose: OtpPurpose,
  code: string,
): { ok: true } | { ok: false; code: string; message: string } {
  const challenge = getActiveChallenge(normalizedEmail, purpose);
  if (!challenge) {
    return {
      ok: false,
      code: "OTP_EXPIRED",
      message: "Код истёк или не найден. Запросите новый 6-значный код.",
    };
  }

  const candidateHash = hashOtpCode(challenge.id, code);
  const expectedBuf = Buffer.from(challenge.codeHash, "hex");
  const candidateBuf = Buffer.from(candidateHash, "hex");
  const matches =
    expectedBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(expectedBuf, candidateBuf);

  if (!matches) {
    challenge.attempts += 1;
    const remaining = challenge.maxAttempts - challenge.attempts;
    if (remaining <= 0) {
      challenge.consumed = true;
      persistStore();
      return {
        ok: false,
        code: "OTP_LOCKED",
        message:
          "Превышено число неверных попыток. Запросите новый 6-значный код.",
      };
    }
    persistStore();
    return {
      ok: false,
      code: "OTP_INVALID",
      message: `Неверный 6-значный код. Осталось попыток: ${remaining}.`,
    };
  }

  challenge.consumed = true;
  persistStore();
  return { ok: true };
}

function getActivePhoneChallenge(
  normalizedPhone: string,
  channel?: PhoneChannel,
): StoredPhoneChallenge | undefined {
  const now = Date.now();
  return Object.values(store.phoneChallenges)
    .filter(
      (c) =>
        c.normalizedPhone === normalizedPhone &&
        (!channel || c.channel === channel) &&
        !c.consumed &&
        c.expiresAt > now,
    )
    .sort((a, b) => b.lastSentAt - a.lastSentAt)[0];
}

function verifyPhoneOtpChallenge(
  normalizedPhone: string,
  pin: string,
): { ok: true } | { ok: false; code: string; message: string } {
  const challenge = getActivePhoneChallenge(normalizedPhone);
  if (!challenge) {
    return {
      ok: false,
      code: "OTP_EXPIRED",
      message: "Код истёк или не найден. Запросите новый 4-значный код.",
    };
  }

  const candidateHash = hashOtpCode(challenge.id, pin);
  const expectedBuf = Buffer.from(challenge.codeHash, "hex");
  const candidateBuf = Buffer.from(candidateHash, "hex");
  const matches =
    expectedBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(expectedBuf, candidateBuf);

  if (!matches) {
    challenge.attempts += 1;
    const remaining = challenge.maxAttempts - challenge.attempts;
    if (remaining <= 0) {
      challenge.consumed = true;
      persistStore();
      return {
        ok: false,
        code: "OTP_LOCKED",
        message: "Превышено число неверных попыток. Запросите код заново.",
      };
    }
    persistStore();
    return {
      ok: false,
      code: "OTP_INVALID",
      message: `Неверный 4-значный код. Осталось попыток: ${remaining}.`,
    };
  }

  challenge.consumed = true;
  persistStore();
  return { ok: true };
}

function sanitizeCharacterProfile(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const allowedKeys = [
    "nickname",
    "homeClub",
    "archetypeId",
    "courtSide",
    "dominantHand",
    "playStyle",
    "racketShape",
    "coreType",
    "faceMaterial",
    "shoeSole",
    "gripSetup",
    "accent",
  ];

  const clean: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    const val = input[key];
    if (typeof val === "string") {
      clean[key] = val.trim().slice(0, 64);
    }
  }
  return clean;
}

function sanitizeChatThreads(raw: unknown): unknown[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Record<string, unknown>).id === "string" &&
        Array.isArray((item as Record<string, unknown>).messages),
    )
    .slice(0, 30)
    .map((t) => ({
      id: String(t.id).slice(0, 64),
      title: typeof t.title === "string" ? t.title.slice(0, 100) : "Диалог",
      sessionId: typeof t.sessionId === "string" ? t.sessionId.slice(0, 128) : "",
      playerLevel:
        typeof t.playerLevel === "string" ? t.playerLevel.slice(0, 40) : "Любитель",
      topic:
        typeof t.topic === "string" ? t.topic.slice(0, 60) : "Подбор ракетки",
      createdAt:
        typeof t.createdAt === "string"
          ? t.createdAt.slice(0, 40)
          : new Date().toISOString(),
      updatedAt:
        typeof t.updatedAt === "string"
          ? t.updatedAt.slice(0, 40)
          : new Date().toISOString(),
      messages: (t.messages as unknown[])
        .filter(
          (m): m is Record<string, unknown> =>
            typeof m === "object" &&
            m !== null &&
            ((m as Record<string, unknown>).role === "user" ||
              (m as Record<string, unknown>).role === "assistant") &&
            typeof (m as Record<string, unknown>).text === "string",
        )
        .slice(-60)
        .map((m) => ({
          id: typeof m.id === "string" ? m.id.slice(0, 64) : crypto.randomUUID(),
          role: m.role,
          text: String(m.text).slice(0, 8000),
          createdAt:
            typeof m.createdAt === "string"
              ? m.createdAt.slice(0, 40)
              : new Date().toISOString(),
          isError: Boolean(m.isError),
        })),
    }));
}

function handleMailerError(res: Response, error: unknown) {
  if (error instanceof EmailNotConfiguredError) {
    res.status(503).json({
      code: error.code,
      message: error.message,
    });
    return;
  }
  const message =
    error instanceof Error
      ? error.message
      : "Не удалось отправить письмо с кодом.";
  res.status(502).json({
    code: "EMAIL_SEND_FAILED",
    message,
  });
}

export function createAuthRouter(): express.Router {
  const router = express.Router();
  router.use(resolveAuth);

  if (process.env.TELEGRAM_BOT_TOKEN?.trim()) {
    startTelegramPolling();
  }

  router.get("/auth/status", (_req, res) => {
    const status = getEmailDeliveryStatus();
    res.json({
      emailConfigured: status.configured,
      deliveryMode: status.mode,
      phone: getPhoneProviderCapabilities(),
    });
  });

  router.post("/auth/phone/request", async (req, res) => {
    const normalizedPhone = normalizePhoneNumber(req.body?.phone);
    if (!normalizedPhone) {
      res.status(400).json({
        code: "INVALID_PHONE",
        message: "Введите корректный номер телефона (например, +7 999 123-45-67).",
      });
      return;
    }

    const rawChannel = req.body?.channel;
    const allowedChannels: PhoneChannel[] = ["telegram", "flashcall", "sms"];
    const channel: PhoneChannel = allowedChannels.includes(rawChannel)
      ? rawChannel
      : "telegram";

    const ip = getClientIp(req);
    if (
      !checkRateLimit(`phone:ip:${ip}`, 15) ||
      !checkRateLimit(`phone:num:${normalizedPhone}`, 8)
    ) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Слишком много запросов по этому номеру. Подождите несколько минут.",
      });
      return;
    }

    const existing = findUserByPhone(normalizedPhone);
    if (!existing && req.body?.agreementsAccepted !== true) {
      res.json({
        ok: true,
        phone: normalizedPhone,
        channel,
        needsAgreements: true,
      });
      return;
    }

    const activeSameChannel = getActivePhoneChallenge(normalizedPhone, channel);
    const now = Date.now();
    if (activeSameChannel) {
      const elapsed = now - activeSameChannel.lastSentAt;
      if (elapsed < RESEND_COOLDOWN_MS) {
        const cooldownSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        res.status(429).json({
          code: "COOLDOWN_ACTIVE",
          channel,
          cooldownSeconds,
          message: `Повторный запрос возможен через ${cooldownSeconds} сек.`,
        });
        return;
      }
    }

    let finalPin = generateFourDigitPin();
    let botUrl: string | undefined;

    try {
      if (channel === "telegram") {
        const tg = registerTelegramPhoneChallenge({
          normalizedPhone,
          pin: finalPin,
        });
        botUrl = tg.botUrl;
      } else if (channel === "flashcall") {
        const callResult = await dispatchFlashCall({
          phone: normalizedPhone,
          pin: finalPin,
        });
        finalPin = callResult.finalPin;
      } else {
        await dispatchSmsPin({ phone: normalizedPhone, pin: finalPin });
      }
    } catch (error) {
      if (error instanceof PhoneProviderNotConfiguredError) {
        res.status(503).json({
          code: error.code,
          channel,
          message: error.message,
        });
        return;
      }
      const message =
        error instanceof Error
          ? error.message
          : "Не удалось отправить код на номер телефона.";
      res.status(502).json({
        code: "PHONE_SEND_FAILED",
        channel,
        message,
      });
      return;
    }

    // Invalidate any previous active challenges for this phone
    for (const ch of Object.values(store.phoneChallenges)) {
      if (ch.normalizedPhone === normalizedPhone && !ch.consumed) {
        ch.consumed = true;
      }
    }

    const challengeId = crypto.randomUUID();
    store.phoneChallenges[challengeId] = {
      id: challengeId,
      normalizedPhone,
      channel,
      codeHash: hashOtpCode(challengeId, finalPin),
      attempts: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      expiresAt: now + OTP_TTL_MS,
      lastSentAt: now,
      consumed: false,
    };
    persistStore();

    res.json({
      ok: true,
      phone: normalizedPhone,
      channel,
      cooldownSeconds: 60,
      ...(botUrl ? { botUrl } : {}),
    });
  });

  router.post("/auth/phone/verify", (req, res) => {
    const normalizedPhone = normalizePhoneNumber(req.body?.phone);
    const pin = validateFourDigitPin(req.body?.pin);
    if (!normalizedPhone || !pin) {
      res.status(400).json({
        code: "INVALID_INPUT",
        message: "Укажите номер телефона и 4-значный код подтверждения.",
      });
      return;
    }

    const ip = getClientIp(req);
    if (!checkRateLimit(`phone-verify:ip:${ip}`, 25)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Слишком много попыток ввода кода. Попробуйте позже.",
      });
      return;
    }

    const existing = findUserByPhone(normalizedPhone);
    if (!existing && req.body?.agreementsAccepted !== true) {
      res.status(400).json({
        code: "AGREEMENTS_REQUIRED",
        message:
          "Для регистрации нового номера необходимо согласие на обработку данных.",
      });
      return;
    }

    const verification = verifyPhoneOtpChallenge(normalizedPhone, pin);
    if (!verification.ok) {
      res.status(400).json({
        code: verification.code,
        message: verification.message,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    let user = existing;
    if (!user) {
      const id = crypto.randomUUID();
      user = {
        id,
        email: null,
        normalizedEmail: null,
        phone: normalizedPhone,
        normalizedPhone,
        displayName: `Игрок •${normalizedPhone.slice(-4)}`,
        passwordHash: null,
        emailVerified: false,
        phoneVerified: true,
        tokenVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.users[id] = user;
    } else {
      user.phone = normalizedPhone;
      user.normalizedPhone = normalizedPhone;
      user.phoneVerified = true;
      user.updatedAt = nowIso;
    }
    persistStore();

    const sessionToken = createSessionForUser(req, res, user);
    res.json({
      ok: true,
      user: toSafeUser(user),
      sessionToken,
      characterProfile: user.characterProfile ?? null,
      chatThreads: user.chatThreads ?? null,
    });
  });

  router.get("/auth/me", (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({
      authenticated: true,
      user: toSafeUser(req.authUser),
      characterProfile: req.authUser.characterProfile ?? null,
      chatThreads: req.authUser.chatThreads ?? null,
    });
  });

  router.post("/auth/register", async (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    if (!email) {
      res.status(400).json({
        code: "INVALID_EMAIL",
        message: "Введите корректный адрес электронной почты.",
      });
      return;
    }

    const password = validatePassword(req.body?.password);
    if (!password) {
      res.status(400).json({
        code: "WEAK_PASSWORD",
        message: "Пароль должен содержать от 8 до 128 символов.",
      });
      return;
    }

    const ip = getClientIp(req);
    if (
      !checkRateLimit(`otp:ip:${ip}`, 12) ||
      !checkRateLimit(`otp:email:${email}`, 8)
    ) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message:
          "Слишком много запросов кода. Подождите несколько минут и попробуйте снова.",
      });
      return;
    }

    const existing = findUserByEmail(email);
    if (existing && existing.emailVerified) {
      res.status(409).json({
        code: "EMAIL_ALREADY_REGISTERED",
        message:
          "Аккаунт с этой почтой уже подтверждён. Войдите или восстановите пароль.",
      });
      return;
    }

    const displayName = sanitizeDisplayName(req.body?.displayName, email);
    const nowIso = new Date().toISOString();
    const passwordHash = hashPassword(password);

    if (existing) {
      existing.displayName = displayName;
      existing.passwordHash = passwordHash;
      existing.updatedAt = nowIso;
    } else {
      const id = crypto.randomUUID();
      store.users[id] = {
        id,
        email,
        normalizedEmail: email,
        displayName,
        passwordHash,
        emailVerified: false,
        tokenVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }
    persistStore();

    try {
      const sent = await issueAndSendOtp({
        normalizedEmail: email,
        purpose: "register",
        displayName,
      });
      if (sent.cooldownRemaining) {
        res.status(429).json({
          code: "COOLDOWN_ACTIVE",
          cooldownSeconds: sent.cooldownRemaining,
          message: `Повторная отправка кода доступна через ${sent.cooldownRemaining} сек.`,
        });
        return;
      }
      res.json({
        ok: true,
        email,
        cooldownSeconds: 60,
      });
    } catch (error) {
      handleMailerError(res, error);
    }
  });

  router.post("/auth/verify-email", (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    const code = validateSixDigitCode(req.body?.code);
    if (!email || !code) {
      res.status(400).json({
        code: "INVALID_INPUT",
        message: "Укажите почту и 6-значный код подтверждения.",
      });
      return;
    }

    const user = findUserByEmail(email);
    if (!user) {
      res.status(404).json({
        code: "USER_NOT_FOUND",
        message: "Регистрация для этой почты не найдена.",
      });
      return;
    }

    const verification = verifyOtpChallenge(email, "register", code);
    if (!verification.ok) {
      res.status(400).json({
        code: verification.code,
        message: verification.message,
      });
      return;
    }

    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    persistStore();

    const sessionToken = createSessionForUser(req, res, user);
    res.json({
      ok: true,
      user: toSafeUser(user),
      sessionToken,
      characterProfile: user.characterProfile ?? null,
      chatThreads: user.chatThreads ?? null,
    });
  });

  router.post("/auth/login", async (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || !password) {
      res.status(400).json({
        code: "INVALID_INPUT",
        message: "Введите электронную почту и пароль.",
      });
      return;
    }

    const ip = getClientIp(req);
    if (!checkRateLimit(`login:ip:${ip}`, 20)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Слишком много попыток входа. Попробуйте позже.",
      });
      return;
    }

    const user = findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({
        code: "INVALID_CREDENTIALS",
        message: "Неверная почта или пароль.",
      });
      return;
    }

    if (!user.emailVerified) {
      try {
        const sent = await issueAndSendOtp({
          normalizedEmail: email,
          purpose: "register",
          displayName: user.displayName,
        });
        res.status(403).json({
          code: "EMAIL_NOT_VERIFIED",
          email,
          cooldownSeconds: sent.cooldownRemaining ?? 60,
          message:
            "Почта ещё не подтверждена. Введите 6-значный код из письма.",
        });
        return;
      } catch (error) {
        handleMailerError(res, error);
        return;
      }
    }

    const sessionToken = createSessionForUser(req, res, user);
    res.json({
      ok: true,
      user: toSafeUser(user),
      sessionToken,
      characterProfile: user.characterProfile ?? null,
      chatThreads: user.chatThreads ?? null,
    });
  });

  router.post("/auth/login-code/request", async (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    if (!email) {
      res.status(400).json({
        code: "INVALID_EMAIL",
        message: "Введите корректный адрес электронной почты.",
      });
      return;
    }

    const ip = getClientIp(req);
    if (
      !checkRateLimit(`otp:ip:${ip}`, 12) ||
      !checkRateLimit(`otp:email:${email}`, 8)
    ) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Слишком много запросов кода. Подождите несколько минут.",
      });
      return;
    }

    const existing = findUserByEmail(email);

    try {
      const sent = await issueAndSendOtp({
        normalizedEmail: email,
        purpose: "login",
        displayName: existing?.displayName,
      });
      if (sent.cooldownRemaining) {
        res.status(429).json({
          code: "COOLDOWN_ACTIVE",
          cooldownSeconds: sent.cooldownRemaining,
          message: `Новый код можно запросить через ${sent.cooldownRemaining} сек.`,
        });
        return;
      }

      res.json({
        ok: true,
        email,
        cooldownSeconds: 60,
      });
    } catch (error) {
      handleMailerError(res, error);
    }
  });

  router.post("/auth/login-code/verify", (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    const code = validateSixDigitCode(req.body?.code);
    if (!email || !code) {
      res.status(400).json({
        code: "INVALID_INPUT",
        message: "Укажите почту и 6-значный код из письма.",
      });
      return;
    }

    const verification = verifyOtpChallenge(email, "login", code);
    if (!verification.ok) {
      res.status(400).json({
        code: verification.code,
        message: verification.message,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    let user = findUserByEmail(email);
    if (!user) {
      const id = crypto.randomUUID();
      user = {
        id,
        email,
        normalizedEmail: email,
        displayName: sanitizeDisplayName(req.body?.displayName, email),
        passwordHash: null,
        emailVerified: true,
        tokenVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.users[id] = user;
    } else {
      user.emailVerified = true;
      user.updatedAt = nowIso;
    }
    persistStore();

    const sessionToken = createSessionForUser(req, res, user);
    res.json({
      ok: true,
      user: toSafeUser(user),
      sessionToken,
      characterProfile: user.characterProfile ?? null,
      chatThreads: user.chatThreads ?? null,
    });
  });

  router.post("/auth/forgot-password", async (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    if (!email) {
      res.status(400).json({
        code: "INVALID_EMAIL",
        message: "Введите корректный адрес электронной почты.",
      });
      return;
    }

    const ip = getClientIp(req);
    if (
      !checkRateLimit(`otp:ip:${ip}`, 12) ||
      !checkRateLimit(`otp:email:${email}`, 8)
    ) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Слишком много запросов. Подождите несколько минут.",
      });
      return;
    }

    const existing = findUserByEmail(email);
    if (!existing) {
      // Avoid account enumeration: respond identically if account does not exist
      res.json({
        ok: true,
        email,
        cooldownSeconds: 60,
        message:
          "Если аккаунт с такой почтой зарегистрирован, мы отправили 6-значный код восстановления.",
      });
      return;
    }

    try {
      const sent = await issueAndSendOtp({
        normalizedEmail: email,
        purpose: "reset",
        displayName: existing.displayName,
      });
      if (sent.cooldownRemaining) {
        res.status(429).json({
          code: "COOLDOWN_ACTIVE",
          cooldownSeconds: sent.cooldownRemaining,
          message: `Повторная отправка доступна через ${sent.cooldownRemaining} сек.`,
        });
        return;
      }

      res.json({
        ok: true,
        email,
        cooldownSeconds: 60,
        message:
          "Если аккаунт с такой почтой зарегистрирован, мы отправили 6-значный код восстановления.",
      });
    } catch (error) {
      handleMailerError(res, error);
    }
  });

  router.post("/auth/reset-password", (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    const code = validateSixDigitCode(req.body?.code);
    const newPassword = validatePassword(req.body?.newPassword);

    if (!email || !code) {
      res.status(400).json({
        code: "INVALID_INPUT",
        message: "Укажите почту и 6-значный код восстановления.",
      });
      return;
    }
    if (!newPassword) {
      res.status(400).json({
        code: "WEAK_PASSWORD",
        message: "Новый пароль должен содержать от 8 до 128 символов.",
      });
      return;
    }

    const user = findUserByEmail(email);
    if (!user) {
      res.status(400).json({
        code: "OTP_EXPIRED",
        message: "Код истёк или не найден. Запросите новый 6-значный код.",
      });
      return;
    }

    const verification = verifyOtpChallenge(email, "reset", code);
    if (!verification.ok) {
      res.status(400).json({
        code: verification.code,
        message: verification.message,
      });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.emailVerified = true;
    user.tokenVersion += 1; // Invalidate all previous sessions across devices
    user.updatedAt = new Date().toISOString();
    persistStore();

    const sessionToken = createSessionForUser(req, res, user);
    res.json({
      ok: true,
      user: toSafeUser(user),
      sessionToken,
      characterProfile: user.characterProfile ?? null,
      chatThreads: user.chatThreads ?? null,
    });
  });

  router.post("/auth/resend-code", async (req, res) => {
    const email = normalizeAndValidateEmail(req.body?.email);
    const purposeRaw = req.body?.purpose;
    const allowedPurposes: OtpPurpose[] = ["register", "login", "reset"];
    if (!email || !allowedPurposes.includes(purposeRaw)) {
      res.status(400).json({
        code: "INVALID_INPUT",
        message: "Некорректные параметры повторной отправки кода.",
      });
      return;
    }
    const purpose = purposeRaw as OtpPurpose;

    const ip = getClientIp(req);
    if (
      !checkRateLimit(`otp:ip:${ip}`, 12) ||
      !checkRateLimit(`otp:email:${email}`, 8)
    ) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Слишком много запросов. Попробуйте через несколько минут.",
      });
      return;
    }

    const existing = findUserByEmail(email);
    if (purpose === "reset" && !existing) {
      res.json({ ok: true, cooldownSeconds: 60 });
      return;
    }
    if (purpose === "register" && (!existing || existing.emailVerified)) {
      res.status(400).json({
        code: "CANNOT_RESEND",
        message: "Невозможно повторно отправить код подтверждения для этого адреса.",
      });
      return;
    }

    try {
      const sent = await issueAndSendOtp({
        normalizedEmail: email,
        purpose,
        displayName: existing?.displayName,
      });
      if (sent.cooldownRemaining) {
        res.status(429).json({
          code: "COOLDOWN_ACTIVE",
          cooldownSeconds: sent.cooldownRemaining,
          message: `Повторная отправка доступна через ${sent.cooldownRemaining} сек.`,
        });
        return;
      }

      res.json({
        ok: true,
        cooldownSeconds: 60,
      });
    } catch (error) {
      handleMailerError(res, error);
    }
  });

  router.post(
    "/auth/change-password/request-code",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      if (!user.normalizedEmail) {
        res.status(400).json({
          code: "EMAIL_NOT_LINKED",
          message:
            "К этому аккаунту не привязана почта для получения 6-значного кода.",
        });
        return;
      }

      const ip = getClientIp(req);
      if (
        !checkRateLimit(`otp:ip:${ip}`, 12) ||
        !checkRateLimit(`otp:email:${user.normalizedEmail}`, 8)
      ) {
        res.status(429).json({
          code: "RATE_LIMITED",
          message: "Слишком много запросов кода.",
        });
        return;
      }

      try {
        const sent = await issueAndSendOtp({
          normalizedEmail: user.normalizedEmail,
          purpose: "password_change",
          displayName: user.displayName,
        });
        if (sent.cooldownRemaining) {
          res.status(429).json({
            code: "COOLDOWN_ACTIVE",
            cooldownSeconds: sent.cooldownRemaining,
            message: `Повторная отправка доступна через ${sent.cooldownRemaining} сек.`,
          });
          return;
        }
        res.json({
          ok: true,
          cooldownSeconds: 60,
        });
      } catch (error) {
        handleMailerError(res, error);
      }
    },
  );

  router.post(
    "/auth/change-password",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const newPassword = validatePassword(req.body?.newPassword);
      if (!newPassword) {
        res.status(400).json({
          code: "WEAK_PASSWORD",
          message: "Новый пароль должен содержать от 8 до 128 символов.",
        });
        return;
      }

      const currentPassword =
        typeof req.body?.currentPassword === "string"
          ? req.body.currentPassword
          : "";
      const otpCode = validateSixDigitCode(req.body?.code);

      if (otpCode) {
        if (!user.normalizedEmail) {
          res.status(400).json({
            code: "EMAIL_NOT_LINKED",
            message: "К аккаунту не привязана почта для подтверждения кодом.",
          });
          return;
        }
        const verification = verifyOtpChallenge(
          user.normalizedEmail,
          "password_change",
          otpCode,
        );
        if (!verification.ok) {
          res.status(400).json({
            code: verification.code,
            message: verification.message,
          });
          return;
        }
      } else if (user.passwordHash) {
        if (!verifyPassword(currentPassword, user.passwordHash)) {
          res.status(401).json({
            code: "INVALID_CURRENT_PASSWORD",
            message:
              "Неверный текущий пароль. Либо подтвердите смену 6-значным кодом из письма.",
          });
          return;
        }
      } else if (user.phoneVerified && !user.normalizedEmail) {
        // Phone-authenticated user setting their first password
      } else {
        res.status(400).json({
          code: "CODE_REQUIRED",
          message: "Запросите 6-значный код на почту для установки пароля.",
        });
        return;
      }

      user.passwordHash = hashPassword(newPassword);
      user.tokenVersion += 1;
      user.updatedAt = new Date().toISOString();
      persistStore();

      const sessionToken = createSessionForUser(req, res, user);
      res.json({
        ok: true,
        user: toSafeUser(user),
        sessionToken,
      });
    },
  );

  router.post("/auth/logout", (req: AuthenticatedRequest, res) => {
    if (req.authUser && !verifyCsrfIfCookieAuth(req)) {
      res.status(403).json({
        code: "CSRF_REJECTED",
        message: "Запрос отклонён проверкой источника.",
      });
      return;
    }
    if (req.authTokenHash) {
      delete store.sessions[req.authTokenHash];
      persistStore();
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.post(
    "/auth/logout-all",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      user.tokenVersion += 1;
      user.updatedAt = new Date().toISOString();
      for (const [hash, sess] of Object.entries(store.sessions)) {
        if (sess.userId === user.id) {
          delete store.sessions[hash];
        }
      }
      persistStore();
      clearSessionCookie(req, res);
      res.json({ ok: true });
    },
  );

  router.put(
    "/account/profile",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const cleanProfile = sanitizeCharacterProfile(req.body?.characterProfile);
      if (!cleanProfile) {
        res.status(400).json({
          code: "INVALID_PROFILE",
          message: "Некорректные данные профиля персонажа.",
        });
        return;
      }

      user.characterProfile = cleanProfile;
      if (
        typeof cleanProfile.nickname === "string" &&
        cleanProfile.nickname.trim().length > 0 &&
        cleanProfile.nickname.trim() !== "Player One"
      ) {
        user.displayName = cleanProfile.nickname.trim().slice(0, 36);
      }
      user.updatedAt = new Date().toISOString();
      persistStore();

      res.json({ ok: true, user: toSafeUser(user) });
    },
  );

  router.put(
    "/account/chats",
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const cleanThreads = sanitizeChatThreads(req.body?.chatThreads);
      if (!cleanThreads) {
        res.status(400).json({
          code: "INVALID_CHATS",
          message: "Некорректный формат истории диалогов.",
        });
        return;
      }

      user.chatThreads = cleanThreads;
      user.updatedAt = new Date().toISOString();
      persistStore();

      res.json({ ok: true });
    },
  );

  return router;
}
