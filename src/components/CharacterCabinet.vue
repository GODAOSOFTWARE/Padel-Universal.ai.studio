<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  MessageSquare,
  RotateCcw,
  Shield,
  Sliders,
  Smartphone,
  User,
} from "lucide-vue-next";
import type { AuthModalMode, AuthUser } from "../types/auth";
import type {
  CharacterProfile,
  CoreType,
  CourtSide,
  DominantHand,
  FaceMaterial,
  GripSetup,
  PlayStyle,
  RacketShape,
  RockstarAccent,
  ShoeSole,
} from "../types/character";
import {
  ARCHETYPES,
  DEFAULT_CHARACTER,
  ROCKSTAR_ACCENTS,
  buildCharacterReviewPrompt,
  computeCharacterStats,
  getLoadoutSummary,
  loadCharacterProfile,
  saveCharacterProfile,
} from "../utils/characterBuilder";
import {
  AuthApiError,
  changeAccountPassword,
  requestPasswordChangeCode,
  syncAccountProfile,
} from "../services/authApi";
import { loadChatThreads, type ChatThread } from "../utils/chatStorage";
import { authClasses, cabinetClasses } from "../styles/uiClasses";
import OtpCodeInput from "./OtpCodeInput.vue";

const props = withDefaults(
  defineProps<{
    user?: AuthUser | null;
    syncVersion?: number;
    requestedTab?: "character" | "gear" | "chats" | "account";
  }>(),
  {
    user: null,
    syncVersion: 0,
    requestedTab: "character",
  },
);

const emit = defineEmits<{
  (e: "review-with-ai", prompt: string): void;
  (e: "open-widget"): void;
  (e: "open-auth", mode: AuthModalMode): void;
  (e: "logout"): void;
  (e: "logout-all"): void;
  (e: "user-updated", user: AuthUser): void;
}>();

type CabinetTab = "character" | "gear" | "chats" | "account";

const COURT_SIDES: CourtSide[] = ["Слева (Revés)", "Справа (Drive)"];
const HANDS: DominantHand[] = ["Правша", "Левша"];
const PLAY_STYLES: PlayStyle[] = [
  "Агрессивный финишер",
  "Тактик у сетки",
  "Стена у стекла",
  "Универсал",
];

const RACKET_SHAPES: Array<{ value: RacketShape; hint: string }> = [
  { value: "Круглая", hint: "Максимум контроля" },
  { value: "Капля", hint: "Баланс мощи и точности" },
  { value: "Ромб", hint: "Ударная мощь у сетки" },
];

const CORES: Array<{ value: CoreType; hint: string }> = [
  { value: "EVA Soft", hint: "Мягкий выход и комфорт" },
  { value: "Multi-EVA", hint: "Адаптивная плотность" },
  { value: "EVA Hard", hint: "Жёсткий точный отскок" },
];

const FACES: FaceMaterial[] = [
  "Стекловолокно",
  "Карбон 3K",
  "Карбон 12K",
  "Карбон 18K",
];

const SOLES: ShoeSole[] = ["Clay (Ёлочка)", "Omni (Точки)", "Гибрид Pro"];
const GRIPS: GripSetup[] = [
  "Comfort + защита обода",
  "Tacky Pro",
  "Двойной овергрип",
];

const profile = ref<CharacterProfile>(loadCharacterProfile());
const activeTab = ref<CabinetTab>(props.requestedTab ?? "character");
const failedImages = ref<Record<string, boolean>>({});
const savedThreads = ref<ChatThread[]>(loadChatThreads());

// Состояние блока безопасности в «04. Аккаунт и доступ»
const securityMethod = ref<"password" | "code">("code");
const currentPassword = ref("");
const nextPassword = ref("");
const showSecurityPass = ref(false);
const securityCode = ref("");
const securityCodeSent = ref(false);
const securityLoading = ref(false);
const securityError = ref("");
const securitySuccess = ref("");

let syncTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  profile,
  (val) => {
    saveCharacterProfile(val);
    if (props.user) {
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        void syncAccountProfile(val)
          .then((res) => {
            if (res.user) emit("user-updated", res.user);
          })
          .catch(() => {
            // Keep local edits cached even if offline
          });
      }, 650);
    }
  },
  { deep: true },
);

watch(
  () => props.syncVersion,
  () => {
    profile.value = loadCharacterProfile();
    savedThreads.value = loadChatThreads();
  },
);

watch(
  () => props.requestedTab,
  (nextTab) => {
    if (nextTab) activeTab.value = nextTab;
  },
);

watch(
  () => props.user,
  (nextUser) => {
    if (nextUser) {
      securityMethod.value = nextUser.hasPassword
        ? "password"
        : nextUser.email
          ? "code"
          : "password";
    }
    securityError.value = "";
    securitySuccess.value = "";
  },
  { immediate: true },
);

watch(activeTab, (tab) => {
  if (tab === "chats") {
    savedThreads.value = loadChatThreads();
  }
});

const currentArchetype = computed(
  () =>
    ARCHETYPES.find((a) => a.id === profile.value.archetypeId) ?? ARCHETYPES[0],
);
const stats = computed(() => computeCharacterStats(profile.value));
const loadoutSummary = computed(() => getLoadoutSummary(profile.value));
const accent = computed(() => ROCKSTAR_ACCENTS[profile.value.accent]);

const statRows = computed(() => [
  { label: "Мощь удара", value: stats.value.power },
  { label: "Контроль мяча", value: stats.value.control },
  { label: "Игра у сетки", value: stats.value.netPlay },
  { label: "Защита от стекла", value: stats.value.glassDefense },
  { label: "Маневренность", value: stats.value.agility },
]);

const nonEmptyThreads = computed(() =>
  savedThreads.value.filter((t) => t.messages.some((m) => m.role === "user")),
);

const accentEntries = Object.entries(ROCKSTAR_ACCENTS) as Array<
  [RockstarAccent, (typeof ROCKSTAR_ACCENTS)[RockstarAccent]]
>;

function updateField<K extends keyof CharacterProfile>(
  key: K,
  value: CharacterProfile[K],
) {
  profile.value = { ...profile.value, [key]: value };
}

function handleResetBuild() {
  profile.value = { ...DEFAULT_CHARACTER };
}

async function handleSendPasswordChangeCode() {
  securityError.value = "";
  securitySuccess.value = "";
  securityLoading.value = true;
  try {
    await requestPasswordChangeCode();
    securityCodeSent.value = true;
    securitySuccess.value = "Отправили 6-значный код подтверждения на вашу почту.";
  } catch (err) {
    securityError.value =
      err instanceof AuthApiError
        ? err.message
        : "Не удалось отправить код подтверждения.";
  } finally {
    securityLoading.value = false;
  }
}

async function handleSaveNewPassword() {
  securityError.value = "";
  securitySuccess.value = "";
  securityLoading.value = true;
  try {
    const useEmailOtp = Boolean(props.user?.email) && securityMethod.value === "code";
    const res = await changeAccountPassword(
      useEmailOtp
        ? { code: securityCode.value, newPassword: nextPassword.value }
        : {
            currentPassword: currentPassword.value || undefined,
            newPassword: nextPassword.value,
          },
    );
    if (res.user) emit("user-updated", res.user);
    currentPassword.value = "";
    nextPassword.value = "";
    securityCode.value = "";
    securityCodeSent.value = false;
    securitySuccess.value =
      "Пароль обновлён. Остальные сеансы на других устройствах завершены.";
  } catch (err) {
    securityError.value =
      err instanceof AuthApiError
        ? err.message
        : "Не удалось обновить пароль.";
  } finally {
    securityLoading.value = false;
  }
}
</script>

<template>
  <section :class="cabinetClasses.sectionContainer">
    <div :class="cabinetClasses.layoutGrid">
      <!-- Левая колонка: карточка игрока -->
      <div :class="cabinetClasses.leftCardColumn">
        <div :class="cabinetClasses.characterCardShell">
          <div :class="cabinetClasses.characterPortraitFrame">
            <img
              v-if="!failedImages[currentArchetype.id]"
              :key="currentArchetype.id"
              :src="currentArchetype.image"
              :alt="currentArchetype.name"
              referrerpolicy="no-referrer"
              :class="cabinetClasses.characterPortraitImage"
              @error="failedImages[currentArchetype.id] = true"
            />
            <div v-else :class="cabinetClasses.characterPortraitFallback">
              <div>
                <p
                  class="font-brush text-4xl font-bold"
                  :style="{ color: accent.hex }"
                >
                  {{ profile.nickname || "Player One" }}
                </p>
                <p class="mt-2 text-sm text-gray-300">
                  {{ currentArchetype.name }}
                </p>
              </div>
            </div>

            <div :class="cabinetClasses.characterPortraitScrim" />

            <div :class="cabinetClasses.characterPortraitCaption">
              <p :class="cabinetClasses.characterArchetypeMeta">
                <span>{{ currentArchetype.name }}</span>
                <span class="mx-1.5" aria-hidden="true">·</span>
                <span>{{ profile.playStyle }}</span>
              </p>
              <h2 :class="cabinetClasses.characterNicknameTitle">
                {{ profile.nickname.trim() || "Player One" }}
              </h2>
              <p :class="cabinetClasses.characterClubSubtitle">
                <span>{{ profile.courtSide }}</span>
                <span class="mx-1.5" aria-hidden="true">·</span>
                <span>{{ profile.dominantHand }}</span>
                <span class="mx-1.5" aria-hidden="true">·</span>
                <span>{{ profile.homeClub || "Падел Универсал" }}</span>
              </p>
            </div>
          </div>

          <div :class="cabinetClasses.characterStatsSection">
            <div :class="cabinetClasses.characterStatsList">
              <div v-for="row in statRows" :key="row.label">
                <div :class="cabinetClasses.characterStatLabelRow">
                  <span :class="cabinetClasses.characterStatLabel">{{
                    row.label
                  }}</span>
                  <span :class="cabinetClasses.characterStatValue">
                    {{ row.value }}
                  </span>
                </div>
                <div :class="cabinetClasses.characterStatBarTrack">
                  <div
                    :class="cabinetClasses.characterStatBarFill"
                    :style="{
                      width: `${row.value}%`,
                      backgroundColor: accent.hex,
                    }"
                  />
                </div>
              </div>
            </div>

            <div :class="cabinetClasses.characterGearSummaryBox">
              <p :class="cabinetClasses.characterGearSummaryLine">
                <span>Ракетка: {{ profile.racketShape }}</span>
                <span class="mx-1.5" aria-hidden="true">·</span>
                <span>{{ profile.coreType }}</span>
                <span class="mx-1.5" aria-hidden="true">·</span>
                <span>{{ profile.faceMaterial }}</span>
              </p>
              <p class="mt-1 text-gray-400">
                <span>Обувь: {{ profile.shoeSole }}</span>
                <span class="mx-1.5" aria-hidden="true">·</span>
                <span>{{ profile.gripSetup }}</span>
              </p>
            </div>

            <button
              type="button"
              :class="cabinetClasses.characterAiReviewButton"
              :style="{ backgroundColor: accent.hex }"
              @click="
                emit(
                  'review-with-ai',
                  buildCharacterReviewPrompt(profile, stats),
                )
              "
            >
              <MessageSquare class="h-4 w-4" aria-hidden="true" />
              <span>Разобрать сборку с AI-тренером</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Правая колонка: анкета игрока -->
      <div :class="cabinetClasses.rightFormColumn">
        <div :class="cabinetClasses.questionnairePanel">
          <div :class="cabinetClasses.questionnaireHeaderRow">
            <h2 :class="cabinetClasses.questionnaireTitle">Анкета игрока</h2>

            <button
              type="button"
              title="Сбросить настройки по умолчанию"
              :class="cabinetClasses.questionnaireResetIconButton"
              @click="handleResetBuild"
            >
              <RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div :class="cabinetClasses.tabsBar">
            <button
              type="button"
              :class="[
                cabinetClasses.tabButtonBase,
                activeTab === 'character'
                  ? cabinetClasses.tabButtonActive
                  : cabinetClasses.tabButtonInactive,
              ]"
              :style="
                activeTab === 'character'
                  ? { backgroundColor: accent.hex }
                  : undefined
              "
              @click="activeTab = 'character'"
            >
              <User class="h-3.5 w-3.5" aria-hidden="true" />
              <span>01. Образ и стиль</span>
            </button>

            <button
              type="button"
              :class="[
                cabinetClasses.tabButtonBase,
                activeTab === 'gear'
                  ? cabinetClasses.tabButtonActive
                  : cabinetClasses.tabButtonInactive,
              ]"
              :style="
                activeTab === 'gear'
                  ? { backgroundColor: accent.hex }
                  : undefined
              "
              @click="activeTab = 'gear'"
            >
              <Sliders class="h-3.5 w-3.5" aria-hidden="true" />
              <span>02. Сборка экипировки</span>
            </button>

            <button
              type="button"
              :class="[
                cabinetClasses.tabButtonBase,
                activeTab === 'chats'
                  ? cabinetClasses.tabButtonActive
                  : cabinetClasses.tabButtonInactive,
              ]"
              :style="
                activeTab === 'chats'
                  ? { backgroundColor: accent.hex }
                  : undefined
              "
              @click="activeTab = 'chats'"
            >
              <Shield class="h-3.5 w-3.5" aria-hidden="true" />
              <span>03. Мои чаты</span>
            </button>

            <button
              type="button"
              :class="[
                cabinetClasses.tabButtonBase,
                activeTab === 'account'
                  ? cabinetClasses.tabButtonActive
                  : cabinetClasses.tabButtonInactive,
              ]"
              :style="
                activeTab === 'account'
                  ? { backgroundColor: accent.hex }
                  : undefined
              "
              @click="activeTab = 'account'"
            >
              <KeyRound class="h-3.5 w-3.5" aria-hidden="true" />
              <span>04. Аккаунт</span>
            </button>
          </div>

          <!-- Вкладка 1: Образ и стиль -->
          <div
            v-if="activeTab === 'character'"
            :class="cabinetClasses.tabContentStack"
          >
            <div :class="cabinetClasses.twoColGrid">
              <div>
                <label
                  for="char-nickname"
                  :class="cabinetClasses.fieldLabel"
                >
                  Имя или позывной игрока
                </label>
                <input
                  id="char-nickname"
                  v-model="profile.nickname"
                  type="text"
                  maxlength="28"
                  placeholder="Например, Alex Padel"
                  :class="cabinetClasses.textInput"
                />
              </div>

              <div>
                <label for="char-club" :class="cabinetClasses.fieldLabel">
                  Домашний корт / клуб
                </label>
                <input
                  id="char-club"
                  v-model="profile.homeClub"
                  type="text"
                  maxlength="36"
                  placeholder="Падел Универсал · Корт 1"
                  :class="cabinetClasses.textInput"
                />
              </div>
            </div>

            <div>
              <span :class="cabinetClasses.fieldLabel">Архетип персонажа</span>
              <div :class="cabinetClasses.archetypeGrid">
                <button
                  v-for="arch in ARCHETYPES"
                  :key="arch.id"
                  type="button"
                  :class="cabinetClasses.archetypeOptionCard"
                  :style="{
                    borderColor:
                      profile.archetypeId === arch.id ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor:
                      profile.archetypeId === arch.id
                        ? accent.softBg
                        : 'rgba(255, 255, 255, 0.07)',
                  }"
                  @click="updateField('archetypeId', arch.id)"
                >
                  <img
                    :src="arch.image"
                    :alt="arch.name"
                    referrerpolicy="no-referrer"
                    :class="cabinetClasses.archetypeOptionThumb"
                  />
                  <div class="min-w-0">
                    <p :class="cabinetClasses.archetypeOptionName">
                      {{ arch.name }}
                    </p>
                    <p :class="cabinetClasses.archetypeOptionRole">
                      {{ arch.role }}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div :class="cabinetClasses.twoColGrid">
              <div>
                <span :class="cabinetClasses.fieldLabel">Сторона на корте</span>
                <div class="mt-2 grid grid-cols-2 gap-2">
                  <button
                    v-for="side in COURT_SIDES"
                    :key="side"
                    type="button"
                    :class="cabinetClasses.optionButtonCompact"
                    :style="{
                      borderColor:
                        profile.courtSide === side ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                      backgroundColor:
                        profile.courtSide === side ? accent.softBg : 'rgba(255, 255, 255, 0.07)',
                    }"
                    @click="updateField('courtSide', side)"
                  >
                    {{ side }}
                  </button>
                </div>
              </div>

              <div>
                <span :class="cabinetClasses.fieldLabel">Ведущая рука</span>
                <div class="mt-2 grid grid-cols-2 gap-2">
                  <button
                    v-for="hand in HANDS"
                    :key="hand"
                    type="button"
                    :class="cabinetClasses.optionButtonCompact"
                    :style="{
                      borderColor:
                        profile.dominantHand === hand ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                      backgroundColor:
                        profile.dominantHand === hand
                          ? accent.softBg
                          : 'rgba(255, 255, 255, 0.07)',
                    }"
                    @click="updateField('dominantHand', hand)"
                  >
                    {{ hand }}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <span :class="cabinetClasses.fieldLabel">Игровой стиль</span>
              <div :class="cabinetClasses.fourColGrid">
                <button
                  v-for="styleItem in PLAY_STYLES"
                  :key="styleItem"
                  type="button"
                  :class="cabinetClasses.optionButtonWide"
                  :style="{
                    borderColor:
                      profile.playStyle === styleItem ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor:
                      profile.playStyle === styleItem
                        ? accent.softBg
                        : 'rgba(255, 255, 255, 0.07)',
                  }"
                  @click="updateField('playStyle', styleItem)"
                >
                  {{ styleItem }}
                </button>
              </div>
            </div>

            <div>
              <span :class="cabinetClasses.fieldLabel">
                Неоновый акцент карточки
              </span>
              <div :class="cabinetClasses.accentSwatchesRow">
                <button
                  v-for="[key, item] in accentEntries"
                  :key="key"
                  type="button"
                  :class="cabinetClasses.accentSwatchButton"
                  :style="{
                    borderColor:
                      profile.accent === key ? item.hex : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor:
                      profile.accent === key ? item.softBg : 'rgba(255, 255, 255, 0.07)',
                  }"
                  @click="updateField('accent', key)"
                >
                  <span
                    :class="cabinetClasses.accentSwatchDot"
                    :style="{ backgroundColor: item.hex }"
                    aria-hidden="true"
                  />
                  <span>{{ item.label }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Вкладка 2: Сборка экипировки -->
          <div
            v-else-if="activeTab === 'gear'"
            :class="cabinetClasses.tabContentStack"
          >
            <div>
              <span :class="cabinetClasses.fieldLabel">Форма ракетки</span>
              <div :class="cabinetClasses.threeColGrid">
                <button
                  v-for="item in RACKET_SHAPES"
                  :key="item.value"
                  type="button"
                  :class="cabinetClasses.optionCardDetailed"
                  :style="{
                    borderColor:
                      profile.racketShape === item.value
                        ? accent.hex
                        : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor:
                      profile.racketShape === item.value
                        ? accent.softBg
                        : 'rgba(255, 255, 255, 0.07)',
                  }"
                  @click="updateField('racketShape', item.value)"
                >
                  <p :class="cabinetClasses.optionCardTitle">
                    {{ item.value }}
                  </p>
                  <p :class="cabinetClasses.optionCardHint">{{ item.hint }}</p>
                </button>
              </div>
            </div>

            <div>
              <span :class="cabinetClasses.fieldLabel">Сердечник (EVA)</span>
              <div :class="cabinetClasses.threeColGrid">
                <button
                  v-for="item in CORES"
                  :key="item.value"
                  type="button"
                  :class="cabinetClasses.optionCardDetailed"
                  :style="{
                    borderColor:
                      profile.coreType === item.value ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor:
                      profile.coreType === item.value
                        ? accent.softBg
                        : 'rgba(255, 255, 255, 0.07)',
                  }"
                  @click="updateField('coreType', item.value)"
                >
                  <p :class="cabinetClasses.optionCardTitle">
                    {{ item.value }}
                  </p>
                  <p :class="cabinetClasses.optionCardHint">{{ item.hint }}</p>
                </button>
              </div>
            </div>

            <div>
              <span :class="cabinetClasses.fieldLabel">
                Покрытие ударной поверхности
              </span>
              <div :class="cabinetClasses.fourColGrid">
                <button
                  v-for="mat in FACES"
                  :key="mat"
                  type="button"
                  :class="cabinetClasses.optionButtonWide"
                  :style="{
                    borderColor:
                      profile.faceMaterial === mat ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                    backgroundColor:
                      profile.faceMaterial === mat ? accent.softBg : 'rgba(255, 255, 255, 0.07)',
                  }"
                  @click="updateField('faceMaterial', mat)"
                >
                  {{ mat }}
                </button>
              </div>
            </div>

            <div :class="cabinetClasses.twoColGrid">
              <div>
                <span :class="cabinetClasses.fieldLabel">
                  Подошва кроссовок
                </span>
                <div :class="cabinetClasses.optionRowList">
                  <button
                    v-for="sole in SOLES"
                    :key="sole"
                    type="button"
                    :class="cabinetClasses.optionRowButton"
                    :style="{
                      borderColor:
                        profile.shoeSole === sole ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                      backgroundColor:
                        profile.shoeSole === sole ? accent.softBg : 'rgba(255, 255, 255, 0.07)',
                    }"
                    @click="updateField('shoeSole', sole)"
                  >
                    <span>{{ sole }}</span>
                    <span
                      v-if="profile.shoeSole === sole"
                      :style="{ color: accent.hex }"
                    >
                      Выбрано
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <span :class="cabinetClasses.fieldLabel">Намотка и защита</span>
                <div :class="cabinetClasses.optionRowList">
                  <button
                    v-for="grip in GRIPS"
                    :key="grip"
                    type="button"
                    :class="cabinetClasses.optionRowButton"
                    :style="{
                      borderColor:
                        profile.gripSetup === grip ? accent.hex : 'rgba(255, 255, 255, 0.18)',
                      backgroundColor:
                        profile.gripSetup === grip ? accent.softBg : 'rgba(255, 255, 255, 0.07)',
                    }"
                    @click="updateField('gripSetup', grip)"
                  >
                    <span>{{ grip }}</span>
                    <span
                      v-if="profile.gripSetup === grip"
                      :style="{ color: accent.hex }"
                    >
                      Выбрано
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div :class="cabinetClasses.loadoutSynergyCard">
              <p :class="cabinetClasses.loadoutSynergyMeta">
                <span>Баланс: {{ loadoutSummary.balanceLabel }}</span>
                <span class="mx-1.5" aria-hidden="true">·</span>
                <span>Sweet spot: {{ loadoutSummary.sweetSpotLabel }}</span>
              </p>
              <p :class="cabinetClasses.loadoutSynergyText">
                {{ loadoutSummary.synergyNote }}
              </p>
            </div>
          </div>

          <!-- Вкладка 3: Мои чаты -->
          <div
            v-else-if="activeTab === 'chats'"
            :class="cabinetClasses.chatsTabStack"
          >
            <div :class="cabinetClasses.chatsBannerCard">
              <div>
                <p :class="cabinetClasses.chatsBannerTitle">
                  История диалогов с AI-консультантом
                </p>
                <p :class="cabinetClasses.chatsBannerSubtitle">
                  {{
                    user
                      ? "Диалоги синхронизированы с вашим аккаунтом"
                      : "Переписки сохраняются локально — войдите, чтобы привязать к аккаунту"
                  }}
                </p>
              </div>

              <button
                type="button"
                :class="cabinetClasses.chatsOpenWidgetButton"
                :style="{ backgroundColor: accent.hex }"
                @click="emit('open-widget')"
              >
                <span>Открыть виджет</span>
                <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div
              v-if="nonEmptyThreads.length === 0"
              :class="cabinetClasses.chatsEmptyBox"
            >
              <p class="text-sm font-medium text-gray-200">
                Пока нет сохранённых диалогов
              </p>
              <p class="mt-1 text-xs text-gray-300">
                Нажмите «Разобрать сборку с AI-тренером» слева или задайте вопрос
                в виджете.
              </p>
            </div>

            <div v-else :class="cabinetClasses.chatsListStack">
              <button
                v-for="thread in nonEmptyThreads.slice(0, 6)"
                :key="thread.id"
                type="button"
                :class="cabinetClasses.chatsListItemButton"
                @click="emit('open-widget')"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-white">
                    {{ thread.title }}
                  </p>
                  <p class="mt-1 text-xs text-gray-300 tabular-nums">
                    <span>{{ thread.topic }}</span>
                    <span class="mx-1.5" aria-hidden="true">·</span>
                    <span>
                      {{ thread.messages.filter((m) => m.role === "user").length }}
                      вопр.
                    </span>
                  </p>
                </div>
                <ArrowRight
                  class="h-4 w-4 shrink-0 text-gray-300"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          <!-- Вкладка 4: Аккаунт и доступ -->
          <div v-else :class="authClasses.accountTabStack">
            <div v-if="!user" :class="authClasses.accountGlassCard">
              <p :class="authClasses.accountSecurityTitle">
                Войдите по телефону или по почте
              </p>
              <p :class="authClasses.accountSecuritySubtitle">
                Подтвердите номер телефона 4-значным кодом или email 6-значным
                кодом, чтобы сохранять сборку персонажа и историю чатов на
                сервере.
              </p>

              <div class="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  :class="cabinetClasses.chatsOpenWidgetButton"
                  :style="{ backgroundColor: accent.hex }"
                  @click="emit('open-auth', 'login-phone')"
                >
                  <Smartphone class="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Вход по телефону</span>
                </button>

                <button
                  type="button"
                  :class="authClasses.accountSecondaryButton"
                  @click="emit('open-auth', 'register')"
                >
                  <Mail class="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Регистрация по почте</span>
                </button>

                <button
                  type="button"
                  :class="authClasses.accountSecondaryButton"
                  @click="emit('open-auth', 'login-password')"
                >
                  <span>Войти с паролем</span>
                </button>

                <button
                  type="button"
                  :class="authClasses.accountSecondaryButton"
                  @click="emit('open-auth', 'login-code')"
                >
                  <span>Код на почту</span>
                </button>
              </div>
            </div>

            <template v-else>
              <div :class="authClasses.accountGlassCard">
                <div :class="authClasses.accountSummaryRow">
                  <div class="min-w-0">
                    <p :class="authClasses.accountEmailTitle">
                      {{ user.displayName }} · {{ user.phone || user.email }}
                    </p>
                    <p :class="authClasses.accountMetaText">
                      <span>
                        {{
                          user.phoneVerified
                            ? "Телефон подтверждён"
                            : "Почта подтверждена"
                        }}
                      </span>
                      <span class="mx-1.5" aria-hidden="true">·</span>
                      <span>
                        {{
                          user.hasPassword
                            ? "Доступен вход по паролю и по коду"
                            : "Вход по одноразовому коду"
                        }}
                      </span>
                    </p>
                  </div>

                  <div :class="authClasses.accountActionButtonsRow">
                    <button
                      type="button"
                      :class="authClasses.accountSecondaryButton"
                      @click="emit('logout')"
                    >
                      <LogOut class="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Выйти</span>
                    </button>

                    <button
                      type="button"
                      :class="authClasses.accountDangerButton"
                      @click="emit('logout-all')"
                    >
                      <span>Сбросить все сессии</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Смена или установка пароля -->
              <div
                v-if="user.email || user.phoneVerified"
                :class="authClasses.accountGlassCard"
              >
                <p :class="authClasses.accountSecurityTitle">
                  {{
                    user.hasPassword
                      ? "Смена пароля аккаунта"
                      : "Установить пароль для входа"
                  }}
                </p>
                <p :class="authClasses.accountSecuritySubtitle">
                  {{
                    user.email
                      ? "Вы можете подтвердить обновление текущим паролем или 6-значным кодом из письма."
                      : user.hasPassword
                        ? "Подтвердите смену вашим текущим паролем."
                        : "Задайте пароль, если хотите также входить в этот профиль с паролем."
                  }}
                </p>

                <div
                  v-if="user.hasPassword && user.email"
                  :class="authClasses.accountMethodSwitchRow"
                >
                  <button
                    type="button"
                    :class="
                      securityMethod === 'password'
                        ? authClasses.modeTabActive
                        : authClasses.modeTabInactive
                    "
                    @click="securityMethod = 'password'"
                  >
                    По текущему паролю
                  </button>
                  <button
                    type="button"
                    :class="
                      securityMethod === 'code'
                        ? authClasses.modeTabActive
                        : authClasses.modeTabInactive
                    "
                    @click="securityMethod = 'code'"
                  >
                    По 6-значному коду
                  </button>
                </div>

                <div class="mt-4 space-y-3">
                  <div v-if="securityError" :class="authClasses.alertErrorBox">
                    <AlertCircle
                      class="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{{ securityError }}</span>
                  </div>

                  <div
                    v-if="securitySuccess"
                    :class="authClasses.alertSuccessBox"
                  >
                    <CheckCircle2
                      class="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <p>{{ securitySuccess }}</p>
                  </div>
                </div>

                <form
                  class="mt-4 space-y-4"
                  @submit.prevent="handleSaveNewPassword"
                >
                  <div
                    v-if="
                      (securityMethod === 'password' && user.hasPassword) ||
                      (!user.email && user.hasPassword)
                    "
                    :class="authClasses.fieldGroup"
                  >
                    <label
                      for="sec-curr-pass"
                      :class="authClasses.fieldLabel"
                    >
                      Текущий пароль
                    </label>
                    <div :class="authClasses.passwordFieldWrap">
                      <input
                        id="sec-curr-pass"
                        v-model="currentPassword"
                        :type="showSecurityPass ? 'text' : 'password'"
                        required
                        autocomplete="current-password"
                        placeholder="Введите текущий пароль"
                        :class="authClasses.passwordFieldInput"
                      />
                      <button
                        type="button"
                        :class="authClasses.passwordToggleButton"
                        @click="showSecurityPass = !showSecurityPass"
                      >
                        <EyeOff
                          v-if="showSecurityPass"
                          class="h-4 w-4"
                          aria-hidden="true"
                        />
                        <Eye v-else class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div v-else-if="user.email" class="space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span :class="authClasses.fieldLabel">
                        6-значный код подтверждения
                      </span>
                      <button
                        type="button"
                        :disabled="securityLoading"
                        :class="authClasses.inlineLinkButton"
                        @click="handleSendPasswordChangeCode"
                      >
                        {{
                          securityCodeSent
                            ? "Отправить код ещё раз"
                            : "Отправить код на почту"
                        }}
                      </button>
                    </div>
                    <OtpCodeInput
                      v-model="securityCode"
                      :auto-focus="false"
                      :disabled="securityLoading"
                    />
                  </div>

                  <div :class="authClasses.fieldGroup">
                    <label for="sec-new-pass" :class="authClasses.fieldLabel">
                      Новый пароль (минимум 8 символов)
                    </label>
                    <div :class="authClasses.passwordFieldWrap">
                      <input
                        id="sec-new-pass"
                        v-model="nextPassword"
                        :type="showSecurityPass ? 'text' : 'password'"
                        required
                        minlength="8"
                        autocomplete="new-password"
                        placeholder="Введите новый пароль"
                        :class="authClasses.passwordFieldInput"
                      />
                      <button
                        type="button"
                        :class="authClasses.passwordToggleButton"
                        @click="showSecurityPass = !showSecurityPass"
                      >
                        <EyeOff
                          v-if="showSecurityPass"
                          class="h-4 w-4"
                          aria-hidden="true"
                        />
                        <Eye v-else class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    :disabled="
                      securityLoading ||
                      nextPassword.length < 8 ||
                      (Boolean(user.email) &&
                        securityMethod === 'code' &&
                        securityCode.length !== 6)
                    "
                    :class="authClasses.primarySubmitButton"
                  >
                    <KeyRound class="h-4 w-4" aria-hidden="true" />
                    <span>
                      {{
                        securityLoading
                          ? "Сохраняем..."
                          : user.hasPassword
                            ? "Обновить пароль"
                            : "Установить пароль"
                      }}
                    </span>
                  </button>
                </form>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
