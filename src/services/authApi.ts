import type { CharacterProfile } from "../types/character";
import type {
  AuthSessionPayload,
  AuthStatusResponse,
  OtpDispatchResponse,
  OtpPurpose,
  PhoneChannel,
  PhoneDispatchResponse,
} from "../types/auth";
import type { ChatThread } from "../utils/chatStorage";

// Session bearer token kept strictly in JS memory (never localStorage/sessionStorage)
let memorySessionToken: string | null = null;

export class AuthApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly cooldownSeconds?: number;
  readonly email?: string;
  readonly channel?: PhoneChannel;

  constructor(
    message: string,
    options: {
      status: number;
      code: string;
      cooldownSeconds?: number;
      email?: string;
      channel?: PhoneChannel;
    },
  ) {
    super(message);
    this.name = "AuthApiError";
    this.status = options.status;
    this.code = options.code;
    this.cooldownSeconds = options.cooldownSeconds;
    this.email = options.email;
    this.channel = options.channel;
  }
}

async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-Requested-With", "PadelUniversal");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (memorySessionToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${memorySessionToken}`);
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AuthApiError(
      typeof payload?.message === "string"
        ? payload.message
        : "Не удалось выполнить запрос авторизации.",
      {
        status: response.status,
        code: typeof payload?.code === "string" ? payload.code : "AUTH_ERROR",
        cooldownSeconds:
          typeof payload?.cooldownSeconds === "number"
            ? payload.cooldownSeconds
            : undefined,
        email:
          typeof payload?.email === "string" ? payload.email : undefined,
        channel:
          payload?.channel === "telegram" ||
          payload?.channel === "flashcall" ||
          payload?.channel === "sms"
            ? payload.channel
            : undefined,
      },
    );
  }

  if (typeof payload?.sessionToken === "string" && payload.sessionToken) {
    memorySessionToken = payload.sessionToken;
  }

  return payload as T;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>("/api/auth/status", { method: "GET" });
}

export async function fetchCurrentUser(): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/auth/me", { method: "GET" });
}

export async function registerWithEmail(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<OtpDispatchResponse> {
  return apiRequest<OtpDispatchResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function verifyEmailCode(params: {
  email: string;
  code: string;
}): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/auth/verify-email", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
}): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function requestLoginCode(params: {
  email: string;
}): Promise<OtpDispatchResponse> {
  return apiRequest<OtpDispatchResponse>("/api/auth/login-code/request", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function verifyLoginCode(params: {
  email: string;
  code: string;
}): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/auth/login-code/verify", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function requestPhoneCode(params: {
  phone: string;
  channel: PhoneChannel;
  agreementsAccepted?: boolean;
}): Promise<PhoneDispatchResponse> {
  return apiRequest<PhoneDispatchResponse>("/api/auth/phone/request", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function verifyPhoneCode(params: {
  phone: string;
  pin: string;
  agreementsAccepted?: boolean;
}): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/auth/phone/verify", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function resendAuthCode(params: {
  email: string;
  purpose: Exclude<OtpPurpose, "password_change">;
}): Promise<OtpDispatchResponse> {
  return apiRequest<OtpDispatchResponse>("/api/auth/resend-code", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function requestPasswordReset(params: {
  email: string;
}): Promise<OtpDispatchResponse> {
  return apiRequest<OtpDispatchResponse>("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function confirmPasswordReset(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function requestPasswordChangeCode(): Promise<OtpDispatchResponse> {
  return apiRequest<OtpDispatchResponse>("/api/auth/change-password/request-code", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function changeAccountPassword(params: {
  currentPassword?: string;
  code?: string;
  newPassword: string;
}): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function logoutSession(): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    });
  } finally {
    memorySessionToken = null;
  }
}

export async function logoutAllSessions(): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>("/api/auth/logout-all", {
      method: "POST",
      body: JSON.stringify({}),
    });
  } finally {
    memorySessionToken = null;
  }
}

export async function syncAccountProfile(
  characterProfile: CharacterProfile,
): Promise<AuthSessionPayload> {
  return apiRequest<AuthSessionPayload>("/api/account/profile", {
    method: "PUT",
    body: JSON.stringify({ characterProfile }),
  });
}

export async function syncAccountChats(chatThreads: ChatThread[]): Promise<void> {
  await apiRequest<{ ok: boolean }>("/api/account/chats", {
    method: "PUT",
    body: JSON.stringify({ chatThreads }),
  });
}
