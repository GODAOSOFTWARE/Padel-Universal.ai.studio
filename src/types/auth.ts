import type { CharacterProfile } from "./character";
import type { ChatThread } from "../utils/chatStorage";

export type OtpPurpose = "register" | "login" | "reset" | "password_change";
export type PhoneChannel = "telegram" | "flashcall" | "sms";

export type AuthModalMode =
  | "login-phone"
  | "login-password"
  | "login-code"
  | "register"
  | "verify-email"
  | "forgot-password";

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  displayName: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  hasPassword: boolean;
  createdAt: string;
}

export interface AuthSessionPayload {
  ok?: boolean;
  authenticated?: boolean;
  user: AuthUser | null;
  sessionToken?: string;
  characterProfile?: Partial<CharacterProfile> | null;
  chatThreads?: ChatThread[] | null;
}

export interface OtpDispatchResponse {
  ok: boolean;
  email?: string;
  cooldownSeconds?: number;
  message?: string;
}

export interface PhoneDispatchResponse {
  ok: boolean;
  phone: string;
  channel?: PhoneChannel;
  needsAgreements?: boolean;
  cooldownSeconds?: number;
  botUrl?: string;
  message?: string;
}

export interface AuthStatusResponse {
  emailConfigured: boolean;
  deliveryMode: "resend" | "smtp" | "unconfigured";
  phone: {
    telegramConfigured: boolean;
    telegramBotUsername: string | null;
    flashcallConfigured: boolean;
    smsConfigured: boolean;
  };
}
