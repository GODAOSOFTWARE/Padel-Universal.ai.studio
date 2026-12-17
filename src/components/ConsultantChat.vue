<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  AlertCircle,
  ArrowUp,
  Check,
  Copy,
  History,
  MessageSquarePlus,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from "lucide-vue-next";
import type { ChatMessage, ConsultantTopic, PlayerLevel } from "../types/chat";
import {
  resetConsultantSession,
  streamConsultantMessage,
} from "../services/consultantApi";
import {
  type ChatThread,
  createNewThread,
  deriveThreadTitle,
  loadActiveThreadId,
  loadChatThreads,
  saveActiveThreadId,
  saveChatThreads,
} from "../utils/chatStorage";
import { chatClasses } from "../styles/uiClasses";
import FormattedMessage from "./FormattedMessage.vue";

const props = withDefaults(
  defineProps<{
    variant?: "embedded" | "widget";
    playerLevel: PlayerLevel;
    topic: ConsultantTopic;
    externalPrompt?: { id: number; text: string } | null;
    apiConfigured?: boolean | null;
    autoFocusInput?: boolean;
    hasLevelHandler?: boolean;
    hasTopicHandler?: boolean;
    syncVersion?: number;
  }>(),
  {
    variant: "embedded",
    externalPrompt: null,
    apiConfigured: null,
    autoFocusInput: false,
    hasLevelHandler: true,
    hasTopicHandler: true,
    syncVersion: 0,
  },
);

const emit = defineEmits<{
  (e: "change-level", level: PlayerLevel): void;
  (e: "change-topic", topic: ConsultantTopic): void;
  (e: "close-widget"): void;
  (e: "threads-changed", threads: ChatThread[]): void;
}>();

const LEVELS: PlayerLevel[] = [
  "Новичок",
  "Любитель",
  "Продвинутый",
  "Турнирный игрок",
];

const TOPICS: ConsultantTopic[] = [
  "Подбор ракетки",
  "Тактика игры",
  "Правила и счёт",
  "Тренировки и ОФП",
  "Корты и турниры",
];

const STARTER_SUGGESTIONS: Record<ConsultantTopic, string[]> = {
  "Подбор ракетки": [
    "Какую ракетку взять на первый сезон?",
    "Разница между карбоном 3K и 12K?",
  ],
  "Тактика игры": [
    "Когда бить бандеху, а когда вибору?",
    "Как выходить к сетке с партнёром?",
  ],
  "Правила и счёт": [
    "Как работает золотое очко (Star Point)?",
    "Можно ли отбить мяч через своё стекло?",
  ],
  "Тренировки и ОФП": [
    "Разминка на 10 минут перед матчем",
    "3 упражнения для игры у сетки",
  ],
  "Корты и турниры": [
    "Отличие Americano от Mexicano",
    "Как выбрать уровень при записи на матч?",
  ],
};

function initThreads(): ChatThread[] {
  const stored = loadChatThreads();
  if (stored.length > 0) return stored;
  return [createNewThread(props.playerLevel, props.topic)];
}

const threads = ref<ChatThread[]>(initThreads());
const activeThreadId = ref<string>((() => {
  const savedId = loadActiveThreadId();
  if (threads.value.some((t) => t.id === savedId)) return savedId;
  return threads.value[0]?.id ?? "";
})());

const activeThread = computed(
  () =>
    threads.value.find((t) => t.id === activeThreadId.value) ?? threads.value[0],
);

const messages = computed(() => activeThread.value?.messages ?? []);
const suggestions = computed(
  () =>
    STARTER_SUGGESTIONS[props.topic] ?? STARTER_SUGGESTIONS["Подбор ракетки"],
);
const savedDialogsCount = computed(
  () =>
    threads.value.filter((t) => t.messages.some((m) => m.role === "user"))
      .length,
);

watch(
  threads,
  (val) => {
    saveChatThreads(val);
    emit("threads-changed", val);
  },
  { deep: true },
);

watch(
  () => props.syncVersion,
  () => {
    const stored = loadChatThreads();
    if (stored.length > 0) {
      threads.value = stored;
      if (!stored.some((t) => t.id === activeThreadId.value)) {
        activeThreadId.value = stored[0].id;
      }
    }
  },
);

watch(
  () => activeThread.value?.id,
  (id) => {
    if (id) {
      if (id !== activeThreadId.value) activeThreadId.value = id;
      saveActiveThreadId(id);
    }
  },
  { immediate: true },
);

const input = ref("");
const isStreaming = ref(false);
const copiedId = ref<string | null>(null);
const showSettings = ref(false);
const showHistory = ref(false);

const abortControllerRef = ref<AbortController | null>(null);
const messagesEndRef = ref<HTMLDivElement | null>(null);
const textareaRef = ref<HTMLTextAreaElement | null>(null);
const handledExternalId = ref<number | null>(null);

function scrollToBottom() {
  nextTick(() => {
    messagesEndRef.value?.scrollIntoView({ behavior: "smooth", block: "end" });
  });
}

watch(
  [messages, isStreaming],
  () => {
    scrollToBottom();
  },
  { deep: true },
);

watch(
  () => [props.autoFocusInput, showHistory.value] as const,
  ([autoFocus, hist]) => {
    if (autoFocus && !hist) {
      setTimeout(() => {
        textareaRef.value?.focus();
      }, 120);
    }
  },
  { immediate: true },
);

function updateThread(
  targetId: string,
  updater: (prev: ChatThread) => ChatThread,
) {
  const next = threads.value.map((t) => (t.id === targetId ? updater(t) : t));
  threads.value = next.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

async function sendMessage(rawText: string) {
  const trimmed = rawText.trim();
  const target = activeThread.value;
  if (!trimmed || isStreaming.value || !target) return;

  const targetThreadId = target.id;
  const nowIso = new Date().toISOString();

  const userMessage: ChatMessage = {
    id: `u-${Date.now()}`,
    role: "user",
    text: trimmed,
    createdAt: nowIso,
  };

  const assistantId = `a-${Date.now() + 1}`;
  const assistantPlaceholder: ChatMessage = {
    id: assistantId,
    role: "assistant",
    text: "",
    createdAt: nowIso,
  };

  const historySnapshot = [...target.messages];
  const currentSessionId = target.sessionId;

  updateThread(targetThreadId, (prev) => {
    const nextMessages = [...prev.messages, userMessage, assistantPlaceholder];
    return {
      ...prev,
      playerLevel: props.playerLevel,
      topic: props.topic,
      title: deriveThreadTitle(nextMessages, prev.title),
      messages: nextMessages,
      updatedAt: nowIso,
    };
  });

  input.value = "";
  if (textareaRef.value) {
    textareaRef.value.style.height = "auto";
  }
  showHistory.value = false;
  isStreaming.value = true;

  const controller = new AbortController();
  abortControllerRef.value = controller;

  try {
    await streamConsultantMessage(
      {
        sessionId: currentSessionId,
        message: trimmed,
        history: historySnapshot,
        playerLevel: props.playerLevel,
        topic: props.topic,
        signal: controller.signal,
      },
      {
        onSession: (nextSessionId) => {
          updateThread(targetThreadId, (prev) => ({
            ...prev,
            sessionId: nextSessionId,
          }));
        },
        onDelta: (chunk) => {
          updateThread(targetThreadId, (prev) => ({
            ...prev,
            updatedAt: new Date().toISOString(),
            messages: prev.messages.map((m) =>
              m.id === assistantId ? { ...m, text: m.text + chunk } : m,
            ),
          }));
        },
        onDone: () => {
          updateThread(targetThreadId, (prev) => ({
            ...prev,
            updatedAt: new Date().toISOString(),
            messages: prev.messages.map((m) =>
              m.id === assistantId && !m.text.trim()
                ? {
                    ...m,
                    text: "Ответ не был получен от модели. Попробуйте отправить вопрос ещё раз.",
                    isError: true,
                  }
                : m,
            ),
          }));
          isStreaming.value = false;
          abortControllerRef.value = null;
        },
        onError: (errMsg) => {
          updateThread(targetThreadId, (prev) => ({
            ...prev,
            updatedAt: new Date().toISOString(),
            messages: prev.messages.map((m) =>
              m.id === assistantId ? { ...m, text: errMsg, isError: true } : m,
            ),
          }));
          isStreaming.value = false;
          abortControllerRef.value = null;
        },
      },
    );
  } catch (err) {
    const isAbort = (err as Error)?.name === "AbortError";
    const errorText = isAbort
      ? "Ответ остановлен."
      : "Не удалось соединиться с сервером консультанта. Повторите попытку.";

    updateThread(targetThreadId, (prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      messages: prev.messages.map((m) => {
        if (m.id !== assistantId) return m;
        if (isAbort && m.text.trim()) return m;
        return {
          ...m,
          text: errorText,
          isError: !isAbort,
        };
      }),
    }));
    isStreaming.value = false;
    abortControllerRef.value = null;
  }
}

watch(
  () => props.externalPrompt,
  (nextPrompt) => {
    if (
      nextPrompt &&
      nextPrompt.id !== handledExternalId.value &&
      nextPrompt.text.trim()
    ) {
      handledExternalId.value = nextPrompt.id;
      void sendMessage(nextPrompt.text);
    }
  },
  { immediate: true },
);

function handleStop() {
  abortControllerRef.value?.abort();
  abortControllerRef.value = null;
  isStreaming.value = false;
}

function handleCreateNewChat() {
  if (isStreaming.value) handleStop();

  const hasUserMessages = activeThread.value?.messages.some(
    (m) => m.role === "user",
  );
  if (!hasUserMessages && activeThread.value) {
    showHistory.value = false;
    textareaRef.value?.focus();
    return;
  }

  const fresh = createNewThread(props.playerLevel, props.topic);
  threads.value = [fresh, ...threads.value];
  activeThreadId.value = fresh.id;
  showHistory.value = false;
  setTimeout(() => textareaRef.value?.focus(), 60);
}

function handleSelectThread(thread: ChatThread) {
  if (isStreaming.value) handleStop();
  activeThreadId.value = thread.id;
  emit("change-level", thread.playerLevel);
  emit("change-topic", thread.topic);
  showHistory.value = false;
}

function handleDeleteThread(e: MouseEvent, thread: ChatThread) {
  e.stopPropagation();
  if (isStreaming.value && thread.id === activeThread.value?.id) {
    handleStop();
  }
  if (thread.sessionId) {
    void resetConsultantSession(thread.sessionId);
  }

  const remaining = threads.value.filter((t) => t.id !== thread.id);
  if (remaining.length === 0) {
    const fresh = createNewThread(props.playerLevel, props.topic);
    threads.value = [fresh];
    activeThreadId.value = fresh.id;
    return;
  }
  threads.value = remaining;
  if (thread.id === activeThread.value?.id) {
    activeThreadId.value = remaining[0].id;
  }
}

async function handleCopy(id: string, text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copiedId.value = id;
    setTimeout(() => {
      if (copiedId.value === id) copiedId.value = null;
    }, 1800);
  } catch {
    // clipboard unavailable
  }
}

function handleTextareaInput(e: Event) {
  const el = e.target as HTMLTextAreaElement;
  input.value = el.value;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    void sendMessage(input.value);
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function formatThreadDate(iso: string): string {
  try {
    const date = new Date(iso);
    const today = new Date();
    const isSameDay =
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();

    if (isSameDay) {
      return date.toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    return date.toLocaleDateString("ru-RU", {
      day: "2-digit",
      month: "short",
    });
  } catch {
    return "";
  }
}
</script>

<template>
  <div
    :class="[
      chatClasses.containerBase,
      variant === 'widget'
        ? chatClasses.containerWidgetSize
        : chatClasses.containerEmbeddedSize,
    ]"
  >
    <!-- Шапка чата -->
    <div :class="chatClasses.headerBar">
      <div class="min-w-0">
        <h3 :class="chatClasses.headerTitle">AI-Консультант</h3>
        <p :class="chatClasses.headerSubtitle">
          <span>{{ playerLevel }}</span>
          <span class="mx-1.5" aria-hidden="true">·</span>
          <span>{{ topic }}</span>
        </p>
      </div>

      <div :class="chatClasses.headerActionsGroup">
        <button
          type="button"
          aria-label="История чатов"
          title="История сохранённых чатов"
          :class="[
            chatClasses.historyToggleButtonBase,
            showHistory
              ? chatClasses.historyToggleActive
              : chatClasses.historyToggleInactive,
          ]"
          @click="
            showHistory = !showHistory;
            showSettings = false;
          "
        >
          <History class="h-3.5 w-3.5" aria-hidden="true" />
          <span class="tabular-nums">{{ savedDialogsCount }}</span>
        </button>

        <button
          type="button"
          title="Начать новый чат"
          aria-label="Новый чат"
          :class="chatClasses.headerIconButton"
          @click="handleCreateNewChat"
        >
          <MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          v-if="hasLevelHandler || hasTopicHandler"
          type="button"
          aria-label="Настроить уровень и тему"
          title="Настроить уровень и тему"
          :class="
            showSettings
              ? chatClasses.settingsIconButtonActive
              : chatClasses.headerIconButton
          "
          @click="
            showSettings = !showSettings;
            showHistory = false;
          "
        >
          <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          v-if="variant === 'widget'"
          type="button"
          aria-label="Закрыть виджет"
          :class="chatClasses.headerIconButton"
          @click="emit('close-widget')"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Панель сохранённых чатов -->
    <div v-if="showHistory" :class="chatClasses.historyDrawerWrapper">
      <div :class="chatClasses.historyDrawerHeader">
        <div>
          <p :class="chatClasses.historyDrawerTitle">Сохранённые диалоги</p>
          <p :class="chatClasses.historyDrawerSubtitle">
            История сохраняется автоматически в браузере
          </p>
        </div>
        <button
          type="button"
          :class="chatClasses.historyNewChatButton"
          @click="handleCreateNewChat"
        >
          <MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Новый чат</span>
        </button>
      </div>

      <div :class="chatClasses.historyThreadsList">
        <div
          v-for="thread in threads"
          :key="thread.id"
          role="button"
          tabindex="0"
          :class="[
            chatClasses.historyThreadCardBase,
            thread.id === activeThread?.id
              ? chatClasses.historyThreadCardActive
              : chatClasses.historyThreadCardInactive,
          ]"
          @click="handleSelectThread(thread)"
          @keydown.enter.prevent="handleSelectThread(thread)"
          @keydown.space.prevent="handleSelectThread(thread)"
        >
          <div class="min-w-0 flex-1">
            <p :class="chatClasses.historyThreadTitle">{{ thread.title }}</p>
            <p :class="chatClasses.historyThreadMeta">
              <span>{{ thread.topic }}</span>
              <span class="mx-1.5" aria-hidden="true">·</span>
              <span>
                {{ thread.messages.filter((m) => m.role === "user").length }}
                вопр.
              </span>
              <span class="mx-1.5" aria-hidden="true">·</span>
              <span>{{ formatThreadDate(thread.updatedAt) }}</span>
            </p>
          </div>

          <button
            type="button"
            aria-label="Удалить чат"
            title="Удалить чат"
            :class="chatClasses.historyDeleteButton"
            @click="handleDeleteThread($event, thread)"
          >
            <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <!-- Основное окно переписки -->
    <template v-else>
      <div v-if="showSettings" :class="chatClasses.settingsPanel">
        <div>
          <span :class="chatClasses.settingsGroupLabel">Ваш уровень</span>
          <div :class="chatClasses.settingsChipsRow">
            <button
              v-for="lvl in LEVELS"
              :key="lvl"
              type="button"
              :class="[
                chatClasses.settingsChipBase,
                playerLevel === lvl
                  ? chatClasses.settingsLevelActive
                  : chatClasses.settingsChipInactive,
              ]"
              @click="emit('change-level', lvl)"
            >
              {{ lvl }}
            </button>
          </div>
        </div>

        <div>
          <span :class="chatClasses.settingsGroupLabel">Тема консультации</span>
          <div :class="chatClasses.settingsChipsRow">
            <button
              v-for="item in TOPICS"
              :key="item"
              type="button"
              :class="[
                chatClasses.settingsChipBase,
                topic === item
                  ? chatClasses.settingsTopicActive
                  : chatClasses.settingsChipInactive,
              ]"
              @click="emit('change-topic', item)"
            >
              {{ item }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="apiConfigured === false" :class="chatClasses.missingKeyBanner">
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p class="leading-relaxed">
          Добавьте
          <span class="font-mono-code font-medium">GEMINI_API_KEY</span> в
          панели
          <strong class="font-semibold">Settings &gt; Secrets</strong>, чтобы
          активировать ответы.
        </p>
      </div>

      <div :class="chatClasses.messagesScrollArea">
        <div
          v-for="msg in messages"
          :key="msg.id"
          :class="
            msg.role === 'user'
              ? chatClasses.messageRowUser
              : chatClasses.messageRowAssistant
          "
        >
          <div
            :class="[
              chatClasses.messageBubbleBase,
              msg.role === 'user'
                ? chatClasses.messageBubbleUser
                : msg.isError
                  ? chatClasses.messageBubbleError
                  : chatClasses.messageBubbleAssistant,
            ]"
          >
            <div
              v-if="msg.role !== 'user' && !msg.text && isStreaming"
              :class="chatClasses.typingIndicatorRow"
            >
              <span>Печатает</span>
              <span class="inline-flex gap-1" aria-hidden="true">
                <span
                  :class="[chatClasses.typingDotBase, '[animation-delay:-0.3s]']"
                />
                <span
                  :class="[
                    chatClasses.typingDotBase,
                    '[animation-delay:-0.15s]',
                  ]"
                />
                <span :class="chatClasses.typingDotBase" />
              </span>
            </div>
            <FormattedMessage
              v-else
              :text="msg.text"
              :is-user="msg.role === 'user'"
            />
          </div>

          <div :class="chatClasses.messageFooterMeta">
            <span>{{ msg.role === "user" ? "Вы" : "Падел Универсал" }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ formatTime(msg.createdAt) }}</span>
            <template
              v-if="
                msg.role !== 'user' && msg.text && !msg.isError && !isStreaming
              "
            >
              <span aria-hidden="true">·</span>
              <button
                type="button"
                :class="chatClasses.messageCopyButton"
                @click="handleCopy(msg.id, msg.text)"
              >
                <template v-if="copiedId === msg.id">
                  <Check class="h-3 w-3" aria-hidden="true" />
                  <span>Скопировано</span>
                </template>
                <template v-else>
                  <Copy class="h-3 w-3" aria-hidden="true" />
                  <span>Копировать</span>
                </template>
              </button>
            </template>
          </div>
        </div>
        <div ref="messagesEndRef" />
      </div>

      <div v-if="!isStreaming" :class="chatClasses.quickPromptsBar">
        <div :class="chatClasses.quickPromptsList">
          <button
            v-for="prompt in suggestions"
            :key="prompt"
            type="button"
            :class="chatClasses.quickPromptButton"
            @click="sendMessage(prompt)"
          >
            {{ prompt }}
          </button>
        </div>
      </div>

      <form
        :class="chatClasses.composerForm"
        @submit.prevent="sendMessage(input)"
      >
        <div :class="chatClasses.composerInputBox">
          <textarea
            ref="textareaRef"
            rows="1"
            :value="input"
            placeholder="Задайте вопрос по паделу..."
            :class="chatClasses.composerTextarea"
            @input="handleTextareaInput"
            @keydown="handleKeyDown"
          />

          <button
            v-if="isStreaming"
            type="button"
            aria-label="Остановить ответ"
            :class="chatClasses.composerStopButton"
            @click="handleStop"
          >
            <Square class="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </button>

          <button
            v-else
            type="submit"
            :disabled="!input.trim()"
            aria-label="Отправить сообщение"
            :class="chatClasses.composerSendButton"
          >
            <ArrowUp class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </template>
  </div>
</template>
