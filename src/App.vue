<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  MessageSquare,
  Moon,
  Sun,
  User,
  X,
} from "lucide-vue-next";
import type { ConsultantTopic, PlayerLevel } from "./types/chat";
import type {
  AuthModalMode,
  AuthSessionPayload,
  AuthUser,
} from "./types/auth";
import { checkConsultantHealth } from "./services/consultantApi";
import {
  fetchCurrentUser,
  logoutAllSessions,
  logoutSession,
  syncAccountChats,
  syncAccountProfile,
} from "./services/authApi";
import {
  DEFAULT_CHARACTER,
  loadCharacterProfile,
  saveCharacterProfile,
} from "./utils/characterBuilder";
import {
  type ChatThread,
  loadChatThreads,
  loadUserPrefs,
  saveChatThreads,
  saveUserPrefs,
} from "./utils/chatStorage";
import {
  authClasses,
  cabinetClasses,
  chatClasses,
  headerClasses,
  heroClasses,
  layoutClasses,
  logoClasses,
  modalClasses,
} from "./styles/uiClasses";
import PadelUniversalLogo from "./components/PadelUniversalLogo.vue";
import ConsultantChat from "./components/ConsultantChat.vue";
import CharacterCabinet from "./components/CharacterCabinet.vue";
import AuthModal from "./components/AuthModal.vue";
import heroCourtImg from "./assets/images/padel_court_hero_1797507313429.jpg";

type ActiveScreen = "home" | "cabinet";

const isEmbedOnly =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("embed") === "1";

const initialPrefs = loadUserPrefs();

const activeScreen = ref<ActiveScreen>("home");
const isDark = ref<boolean>(Boolean(initialPrefs.isDark));
const playerLevel = ref<PlayerLevel>(initialPrefs.playerLevel ?? "Любитель");
const topic = ref<ConsultantTopic>(initialPrefs.topic ?? "Подбор ракетки");
const widgetOpen = ref(false);
const embedModalOpen = ref(false);
const embedTab = ref<"iframe" | "vue">("iframe");
const copiedCode = ref(false);
const apiConfigured = ref<boolean | null>(null);
const heroImgFailed = ref(false);
const externalPrompt = ref<{ id: number; text: string } | null>(null);
const currentUser = ref<AuthUser | null>(null);
const authModalOpen = ref(false);
const authModalMode = ref<AuthModalMode>("login-phone");
const cabinetTabRequest = ref<"character" | "gear" | "chats" | "account">(
  "character",
);
const syncVersion = ref(0);

let chatSyncTimer: ReturnType<typeof setTimeout> | null = null;

function applyAuthenticatedPayload(payload: AuthSessionPayload) {
  if (!payload.user) return;
  currentUser.value = payload.user;

  if (payload.characterProfile) {
    saveCharacterProfile({
      ...DEFAULT_CHARACTER,
      ...payload.characterProfile,
    });
  } else {
    void syncAccountProfile(loadCharacterProfile()).catch(() => {});
  }

  if (Array.isArray(payload.chatThreads) && payload.chatThreads.length > 0) {
    saveChatThreads(payload.chatThreads);
  } else {
    const localThreads = loadChatThreads();
    if (localThreads.some((t) => t.messages.some((m) => m.role === "user"))) {
      void syncAccountChats(localThreads).catch(() => {});
    }
  }

  syncVersion.value += 1;
}

watch(
  [isDark, playerLevel, topic],
  ([darkVal, lvlVal, topicVal]) => {
    const root = document.documentElement;
    if (darkVal) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveUserPrefs({
      isDark: darkVal,
      playerLevel: lvlVal,
      topic: topicVal,
    });
  },
  { immediate: true },
);

onMounted(() => {
  checkConsultantHealth()
    .then((res) => {
      apiConfigured.value = res.configured;
    })
    .catch(() => {
      apiConfigured.value = null;
    });

  if (!isEmbedOnly) {
    fetchCurrentUser()
      .then((res) => {
        if (res.authenticated && res.user) {
          applyAuthenticatedPayload(res);
        }
      })
      .catch(() => {
        // Guest mode fallback
      });
  }
});

const origin =
  typeof window !== "undefined"
    ? window.location.origin
    : "https://your-app-url.run.app";

const iframeCode = computed(
  () => `<iframe
  src="${origin}/?embed=1"
  title="Падел Универсал — AI Консультант"
  style="width: 100%; height: 600px; border: 1px solid #E5E7EB; border-radius: 16px;"
  loading="lazy"
></iframe>`,
);

const vueCode = computed(
  () => `const res = await fetch("${origin}/api/consultant/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    sessionId,
    message,
    playerLevel: "${playerLevel.value}",
    topic: "${topic.value}"
  })
});`,
);

async function handleCopyEmbed() {
  try {
    await navigator.clipboard.writeText(
      embedTab.value === "iframe" ? iframeCode.value : vueCode.value,
    );
    copiedCode.value = true;
    setTimeout(() => {
      copiedCode.value = false;
    }, 1800);
  } catch {
    // clipboard unavailable
  }
}

function handleReviewBuildWithAi(prompt: string) {
  topic.value = "Подбор ракетки";
  widgetOpen.value = true;
  externalPrompt.value = { id: Date.now(), text: prompt };
}

function openAuthModal(mode: AuthModalMode = "login-phone") {
  authModalMode.value = mode;
  authModalOpen.value = true;
}

function openCabinetAccount() {
  cabinetTabRequest.value = "account";
  activeScreen.value = "cabinet";
}

function handleThreadsChanged(nextThreads: ChatThread[]) {
  if (!currentUser.value) return;
  if (chatSyncTimer) clearTimeout(chatSyncTimer);
  chatSyncTimer = setTimeout(() => {
    void syncAccountChats(nextThreads).catch(() => {});
  }, 800);
}

async function handleLogout() {
  await logoutSession();
  currentUser.value = null;
}

async function handleLogoutAll() {
  await logoutAllSessions();
  currentUser.value = null;
}
</script>

<template>
  <!-- Режим чистой встройки (?embed=1) -->
  <div v-if="isEmbedOnly" :class="layoutClasses.embedPageContainer">
    <div :class="layoutClasses.embedInnerWrapper">
      <div :class="layoutClasses.embedTopBar">
        <PadelUniversalLogo compact :class="logoClasses.embedWordmarkColor" />
        <button
          type="button"
          :class="layoutClasses.embedThemeToggleButton"
          @click="isDark = !isDark"
        >
          <template v-if="isDark">
            <Sun class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Светлая</span>
          </template>
          <template v-else>
            <Moon class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Тёмная</span>
          </template>
        </button>
      </div>
      <div :class="layoutClasses.embedChatSlot">
        <ConsultantChat
          variant="embedded"
          :player-level="playerLevel"
          :topic="topic"
          :api-configured="apiConfigured"
          :auto-focus-input="true"
          @change-level="playerLevel = $event"
          @change-topic="topic = $event"
        />
      </div>
    </div>
  </div>

  <!-- Основной интерфейс приложения -->
  <div
    v-else
    :class="[
      layoutClasses.appShellBase,
      activeScreen === 'cabinet'
        ? layoutClasses.appShellCabinetBackground
        : layoutClasses.appShellHomeBackground,
    ]"
  >
    <!-- Единый фон главного экрана и личного кабинета -->
    <div :class="layoutClasses.homeHeroImageLayer">
      <img
        v-if="!heroImgFailed"
        :src="heroCourtImg"
        alt="Игроки на панорамном корте для падела"
        referrerpolicy="no-referrer"
        :class="layoutClasses.homeHeroImage"
        @error="heroImgFailed = true"
      />
      <div v-else :class="layoutClasses.homeHeroFallbackGradient" />
      <div :class="layoutClasses.homeHeroOverlayHorizontal" />
      <div :class="layoutClasses.homeHeroOverlayVertical" />
    </div>

    <!-- Шапка сайта -->
    <header :class="headerClasses.topBar">
      <button
        type="button"
        :class="headerClasses.logoButton"
        @click="activeScreen = 'home'"
      >
        <PadelUniversalLogo />
      </button>

      <nav :class="headerClasses.navList">
        <button
          type="button"
          :class="[
            headerClasses.navLink,
            activeScreen === 'home' ? headerClasses.navLinkActiveHome : '',
          ]"
          @click="activeScreen = 'home'"
        >
          Главная
        </button>
        <button
          type="button"
          :class="[
            headerClasses.navLink,
            activeScreen === 'cabinet' ? headerClasses.navLinkActiveCabinet : '',
          ]"
          @click="
            cabinetTabRequest = 'character';
            activeScreen = 'cabinet';
          "
        >
          Личный кабинет
        </button>
        <button
          type="button"
          :class="headerClasses.navLink"
          @click="isDark = !isDark"
        >
          {{ isDark ? "Виджет: светлый" : "Виджет: тёмный" }}
        </button>
        <button
          type="button"
          :class="headerClasses.navLink"
          @click="embedModalOpen = true"
        >
          Код встройки
        </button>
        <button
          v-if="currentUser"
          type="button"
          :class="headerClasses.navLink"
          @click="openCabinetAccount"
        >
          {{ currentUser.displayName }}
        </button>
        <button
          v-else
          type="button"
          :class="headerClasses.navLink"
          @click="openAuthModal('login-phone')"
        >
          Войти
        </button>
      </nav>

      <div :class="authClasses.headerActionsRow">
        <button
          type="button"
          :class="headerClasses.primaryStartButton"
          @click="widgetOpen = !widgetOpen"
        >
          <MessageSquare class="h-4 w-4" aria-hidden="true" />
          <span>{{ widgetOpen ? "Скрыть чат" : "Начать" }}</span>
        </button>
      </div>
    </header>

    <!-- Главный экран с кортом -->
    <main
      v-if="activeScreen === 'home'"
      id="top"
      :class="heroClasses.section"
    >
      <div :class="heroClasses.contentColumn">
        <p :class="heroClasses.kicker">
          Демонстрация виджета и кабинета для dev.padel-universal.com
        </p>

        <h1 :class="heroClasses.headline">
          Спортивный AI-консультант прямо на экране клуба
        </h1>

        <p :class="heroClasses.description">
          Нажмите «Начать», чтобы открыть виджет в углу экрана, или перейдите в
          личный кабинет для сборки своего персонажа и экипировки.
        </p>

        <div :class="heroClasses.actionsRow">
          <button
            type="button"
            :class="heroClasses.primaryCtaButton"
            @click="widgetOpen = true"
          >
            <span>Начать</span>
            <ArrowRight class="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            :class="heroClasses.secondaryCabinetButton"
            @click="
              cabinetTabRequest = 'character';
              activeScreen = 'cabinet';
            "
          >
            <User class="h-4 w-4" aria-hidden="true" />
            <span>Личный кабинет</span>
          </button>

          <button
            v-if="!currentUser"
            type="button"
            :class="heroClasses.secondaryEmbedButton"
            @click="openAuthModal('login-phone')"
          >
            <span>Войти / Регистрация</span>
          </button>

          <button
            type="button"
            :class="heroClasses.secondaryEmbedButton"
            @click="embedModalOpen = true"
          >
            <Code2 class="h-4 w-4" aria-hidden="true" />
            <span>Код встройки</span>
          </button>
        </div>
      </div>
    </main>

    <!-- Личный кабинет -->
    <main v-else :class="cabinetClasses.mainWrapper">
      <CharacterCabinet
        :user="currentUser"
        :sync-version="syncVersion"
        :requested-tab="cabinetTabRequest"
        @review-with-ai="handleReviewBuildWithAi"
        @open-widget="widgetOpen = true"
        @open-auth="openAuthModal"
        @logout="handleLogout"
        @logout-all="handleLogoutAll"
        @user-updated="currentUser = $event"
      />
    </main>

    <!-- Модальное окно авторизации, регистрации и восстановления -->
    <AuthModal
      :open="authModalOpen"
      :initial-mode="authModalMode"
      @close="authModalOpen = false"
      @authenticated="applyAuthenticatedPayload"
    />

    <!-- Модальное окно с кодом интеграции -->
    <div
      v-if="embedModalOpen"
      :class="modalClasses.backdrop"
      @click="embedModalOpen = false"
    >
      <div :class="modalClasses.dialogCard" @click.stop>
        <div :class="modalClasses.dialogHeader">
          <div>
            <h2 :class="modalClasses.dialogTitle">
              Встроить виджет на dev.padel-universal.com
            </h2>
            <p :class="modalClasses.dialogSubtitle">
              Скопируйте код iframe или запрос к API для вашего Vue-виджета.
            </p>
          </div>
          <button
            type="button"
            aria-label="Закрыть окно"
            :class="modalClasses.dialogCloseButton"
            @click="embedModalOpen = false"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div :class="modalClasses.tabsToolbar">
          <div :class="modalClasses.tabsGroup">
            <button
              type="button"
              :class="
                embedTab === 'iframe'
                  ? modalClasses.tabButtonActive
                  : modalClasses.tabButtonInactive
              "
              @click="embedTab = 'iframe'"
            >
              Iframe
            </button>
            <button
              type="button"
              :class="
                embedTab === 'vue'
                  ? modalClasses.tabButtonActive
                  : modalClasses.tabButtonInactive
              "
              @click="embedTab = 'vue'"
            >
              Fetch SSE (Vue)
            </button>
          </div>

          <button
            type="button"
            :class="modalClasses.copySnippetButton"
            @click="handleCopyEmbed"
          >
            <template v-if="copiedCode">
              <Check class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Скопировано</span>
            </template>
            <template v-else>
              <Copy class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Копировать</span>
            </template>
          </button>
        </div>

        <pre :class="modalClasses.codeBlock">
          <code>{{ embedTab === "iframe" ? iframeCode : vueCode }}</code>
        </pre>
      </div>
    </div>

    <!-- Плавающий виджет консультанта -->
    <div :class="chatClasses.floatingLauncherAnchor">
      <div v-if="widgetOpen" :class="chatClasses.floatingDrawerWidth">
        <ConsultantChat
          variant="widget"
          :player-level="playerLevel"
          :topic="topic"
          :external-prompt="externalPrompt"
          :api-configured="apiConfigured"
          :auto-focus-input="true"
          :sync-version="syncVersion"
          @change-level="playerLevel = $event"
          @change-topic="topic = $event"
          @threads-changed="handleThreadsChanged"
          @close-widget="widgetOpen = false"
        />
      </div>

      <button
        v-else
        type="button"
        aria-label="Открыть виджет AI-консультанта"
        :class="chatClasses.floatingLauncherButton"
        @click="widgetOpen = true"
      >
        <MessageSquare class="h-4 w-4" aria-hidden="true" />
        <span>AI-Консультант</span>
      </button>
    </div>
  </div>
</template>
