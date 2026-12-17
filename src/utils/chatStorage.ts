import type { ChatMessage, ConsultantTopic, PlayerLevel } from "../types/chat";

export interface ChatThread {
  id: string;
  title: string;
  sessionId: string;
  playerLevel: PlayerLevel;
  topic: ConsultantTopic;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

const THREADS_STORAGE_KEY = "padel_universal_chat_threads_v1";
const ACTIVE_ID_STORAGE_KEY = "padel_universal_active_thread_v1";
const PREFS_STORAGE_KEY = "padel_universal_prefs_v1";

export function createWelcomeMessage(): ChatMessage {
  return {
    id: `welcome-${Date.now()}`,
    role: "assistant",
    text: "Привет! Я AI-консультант **Падел Универсал**. Помогу подобрать ракетку, разобрать тактику у сетки и стекла, объяснить правила или подготовиться к турниру. О чём поговорим?",
    createdAt: new Date().toISOString(),
  };
}

export function createNewThread(
  playerLevel: PlayerLevel,
  topic: ConsultantTopic,
): ChatThread {
  const now = new Date().toISOString();
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: "Новый диалог",
    sessionId: "",
    playerLevel,
    topic,
    messages: [createWelcomeMessage()],
    createdAt: now,
    updatedAt: now,
  };
}

export function deriveThreadTitle(messages: ChatMessage[], fallback = "Новый диалог"): string {
  const firstUserMsg = messages.find(
    (m) => m.role === "user" && m.text.trim().length > 0,
  );
  if (!firstUserMsg) return fallback;
  const clean = firstUserMsg.text.trim().replace(/\s+/g, " ");
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean;
}

export function loadChatThreads(): ChatThread[] {
  try {
    const raw = localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatThread =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        Array.isArray(item.messages) &&
        item.messages.length > 0,
    );
  } catch {
    return [];
  }
}

export function saveChatThreads(threads: ChatThread[]): void {
  try {
    // Keep up to 30 most recent threads to respect browser storage limits
    const trimmed = threads.slice(0, 30);
    localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadActiveThreadId(): string {
  try {
    return localStorage.getItem(ACTIVE_ID_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveActiveThreadId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_ID_STORAGE_KEY, id);
  } catch {
    // Ignore
  }
}

export interface UserPrefs {
  isDark?: boolean;
  playerLevel?: PlayerLevel;
  topic?: ConsultantTopic;
}

export function loadUserPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveUserPrefs(prefs: UserPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}
