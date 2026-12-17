<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MessageCircle,
  PhoneCall,
  Smartphone,
  X,
} from "lucide-vue-next";
import type {
  AuthModalMode,
  AuthSessionPayload,
  AuthStatusResponse,
  OtpPurpose,
  PhoneChannel,
} from "../types/auth";
import {
  AuthApiError,
  confirmPasswordReset,
  fetchAuthStatus,
  loginWithPassword,
  registerWithEmail,
  requestLoginCode,
  requestPasswordReset,
  requestPhoneCode,
  resendAuthCode,
  verifyEmailCode,
  verifyLoginCode,
  verifyPhoneCode,
} from "../services/authApi";
import { authClasses } from "../styles/uiClasses";
import OtpCodeInput from "./OtpCodeInput.vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    initialMode?: AuthModalMode;
  }>(),
  {
    initialMode: "login-password",
  },
);

const emit = defineEmits<{
  (e: "close"): void;
  (e: "authenticated", payload: AuthSessionPayload): void;
}>();

const mode = ref<AuthModalMode>(props.initialMode);
const email = ref("");
const phone = ref("+7 ");
const phoneChannel = ref<PhoneChannel>("telegram");
const phoneNeedsAgreements = ref(false);
const policyAccepted = ref(false);
const privacyAccepted = ref(false);
const phoneBotUrl = ref("");
const phonePin = ref("");
const phoneStage = ref(false);
const authStatus = ref<AuthStatusResponse | null>(null);

const displayName = ref("");
const password = ref("");
const newPassword = ref("");
const otpCode = ref("");
const showPassword = ref(false);

const codeStage = ref(false);
const codePurpose = ref<Exclude<OtpPurpose, "password_change">>("register");
const loading = ref(false);
const errorMessage = ref("");
const infoMessage = ref("");
const cooldown = ref(0);

let cooldownTimer: ReturnType<typeof setInterval> | null = null;

function stopCooldown() {
  if (cooldownTimer) {
    clearInterval(cooldownTimer);
    cooldownTimer = null;
  }
}

function startCooldown(seconds = 60) {
  stopCooldown();
  cooldown.value = Math.max(1, seconds);
  cooldownTimer = setInterval(() => {
    if (cooldown.value <= 1) {
      cooldown.value = 0;
      stopCooldown();
    } else {
      cooldown.value -= 1;
    }
  }, 1000);
}

onUnmounted(() => {
  stopCooldown();
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      mode.value = props.initialMode;
      errorMessage.value = "";
      infoMessage.value = "";
      otpCode.value = "";
      phonePin.value = "";
      codeStage.value = false;
      phoneStage.value = false;
      phoneNeedsAgreements.value = false;
      phoneBotUrl.value = "";
      fetchAuthStatus()
        .then((status) => {
          authStatus.value = status;
        })
        .catch(() => {});
    }
  },
);

function switchMode(nextMode: AuthModalMode) {
  mode.value = nextMode;
  errorMessage.value = "";
  infoMessage.value = "";
  otpCode.value = "";
  phonePin.value = "";
  codeStage.value = false;
  phoneStage.value = false;
  phoneNeedsAgreements.value = false;
  phoneBotUrl.value = "";
}

const modalHeading = computed(() => {
  if (mode.value === "login-phone") return "Вход по номеру телефона";
  if (mode.value === "verify-email") return "Подтверждение почты";
  if (mode.value === "forgot-password") return "Восстановление доступа";
  if (mode.value === "register") return "Регистрация по почте";
  if (mode.value === "login-code") return "Вход по 6-значному коду";
  return "Вход в личный кабинет";
});

const modalDescription = computed(() => {
  if (mode.value === "login-phone") {
    if (phoneStage.value) {
      if (phoneChannel.value === "flashcall") {
        return `Вам поступает звонок на ${phone.value}. Введите последние 4 цифры входящего номера.`;
      }
      if (phoneChannel.value === "telegram") {
        return `Нажмите «Открыть Telegram», поделитесь контактом для ${phone.value} и введите 4-значный код от бота.`;
      }
      return `Введите 4-значный код из SMS, отправленного на ${phone.value}.`;
    }
    return "Выберите бесплатную проверку номера через Telegram (0 ₽) или звонок / SMS (как на Медкорте).";
  }
  if (mode.value === "verify-email") {
    return `Отправили 6-значный код подтверждения на ${email.value}.`;
  }
  if (mode.value === "forgot-password") {
    return codeStage.value
      ? `Введите 6-значный код из письма для ${email.value} и задайте новый пароль.`
      : "Укажите почту аккаунта — отправим на неё 6-значный код для сброса пароля.";
  }
  if (mode.value === "register") {
    return "Создайте аккаунт игрока — на почту придёт 6-значный код подтверждения.";
  }
  if (mode.value === "login-code") {
    return codeStage.value
      ? `Введите 6-значный код, отправленный на ${email.value}.`
      : "Введите email — пришлём одноразовый 6-значный код без пароля.";
  }
  return "Синхронизируйте профиль игрока, сборку экипировки и чаты с AI-тренером.";
});

function handleApiError(err: unknown) {
  if (err instanceof AuthApiError) {
    errorMessage.value = err.message;
    if (err.cooldownSeconds) {
      startCooldown(err.cooldownSeconds);
    }
    if (err.code === "EMAIL_NOT_VERIFIED") {
      if (err.email) email.value = err.email;
      codePurpose.value = "register";
      mode.value = "verify-email";
      codeStage.value = true;
      infoMessage.value =
        "На вашу почту отправлен свежий 6-значный код подтверждения.";
      errorMessage.value = "";
    }
    return;
  }
  errorMessage.value = "Произошла ошибка соединения с сервером.";
}

async function handleLoginPassword() {
  errorMessage.value = "";
  infoMessage.value = "";
  loading.value = true;
  try {
    const res = await loginWithPassword({
      email: email.value.trim(),
      password: password.value,
    });
    emit("authenticated", res);
    emit("close");
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleRequestLoginCode() {
  errorMessage.value = "";
  infoMessage.value = "";
  loading.value = true;
  try {
    const res = await requestLoginCode({ email: email.value.trim() });
    codePurpose.value = "login";
    codeStage.value = true;
    otpCode.value = "";
    infoMessage.value = "6-значный код отправлен на вашу почту.";
    startCooldown(res.cooldownSeconds ?? 60);
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleVerifyLoginCode() {
  if (otpCode.value.length !== 6 || loading.value) return;
  errorMessage.value = "";
  loading.value = true;
  try {
    const res = await verifyLoginCode({
      email: email.value.trim(),
      code: otpCode.value,
    });
    emit("authenticated", res);
    emit("close");
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleRegister() {
  errorMessage.value = "";
  infoMessage.value = "";
  loading.value = true;
  try {
    const res = await registerWithEmail({
      email: email.value.trim(),
      password: password.value,
      displayName: displayName.value.trim() || undefined,
    });
    codePurpose.value = "register";
    mode.value = "verify-email";
    codeStage.value = true;
    otpCode.value = "";
    infoMessage.value = "6-значный код подтверждения отправлен на почту.";
    startCooldown(res.cooldownSeconds ?? 60);
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleVerifyRegisterCode() {
  if (otpCode.value.length !== 6 || loading.value) return;
  errorMessage.value = "";
  loading.value = true;
  try {
    const res = await verifyEmailCode({
      email: email.value.trim(),
      code: otpCode.value,
    });
    emit("authenticated", res);
    emit("close");
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleRequestResetCode() {
  errorMessage.value = "";
  infoMessage.value = "";
  loading.value = true;
  try {
    const res = await requestPasswordReset({ email: email.value.trim() });
    codePurpose.value = "reset";
    codeStage.value = true;
    otpCode.value = "";
    newPassword.value = "";
    infoMessage.value =
      res.message ??
      "Если аккаунт зарегистрирован, 6-значный код отправлен на почту.";
    startCooldown(res.cooldownSeconds ?? 60);
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleConfirmPasswordReset() {
  if (otpCode.value.length !== 6 || loading.value) return;
  errorMessage.value = "";
  loading.value = true;
  try {
    const res = await confirmPasswordReset({
      email: email.value.trim(),
      code: otpCode.value,
      newPassword: newPassword.value,
    });
    emit("authenticated", res);
    emit("close");
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleResendCurrentCode() {
  if (cooldown.value > 0 || loading.value) return;
  errorMessage.value = "";
  loading.value = true;
  try {
    const res = await resendAuthCode({
      email: email.value.trim(),
      purpose: codePurpose.value,
    });
    infoMessage.value = "Отправили новый 6-значный код на почту.";
    startCooldown(res.cooldownSeconds ?? 60);
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleRequestPhoneCode(overrideChannel?: PhoneChannel) {
  if (overrideChannel) {
    phoneChannel.value = overrideChannel;
  }
  errorMessage.value = "";
  infoMessage.value = "";
  loading.value = true;
  try {
    const agreementsAccepted =
      !phoneNeedsAgreements.value ||
      (policyAccepted.value && privacyAccepted.value);
    const res = await requestPhoneCode({
      phone: phone.value.trim(),
      channel: phoneChannel.value,
      agreementsAccepted:
        phoneNeedsAgreements.value && policyAccepted.value && privacyAccepted.value
          ? true
          : false,
    });
    if (res.phone) {
      phone.value = res.phone;
    }
    if (res.needsAgreements) {
      phoneNeedsAgreements.value = true;
      infoMessage.value =
        "Номер новый — отметьте согласия ниже, как при первом входе, и нажмите «Продолжить».";
      if (!agreementsAccepted) return;
      return;
    }
    phoneStage.value = true;
    phonePin.value = "";
    phoneBotUrl.value = res.botUrl ?? "";
    startCooldown(res.cooldownSeconds ?? 60);
    if (phoneChannel.value === "telegram") {
      infoMessage.value =
        "Перейдите в Telegram-бота и нажмите «Подтвердить мой номер» — бот сразу пришлёт 4 цифры.";
    } else if (phoneChannel.value === "flashcall") {
      infoMessage.value =
        "Идёт входящий звонок. Отвечать не нужно — введите последние 4 цифры номера.";
    } else {
      infoMessage.value = "Отправили SMS с 4-значным кодом на указанный номер.";
    }
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}

async function handleVerifyPhonePin() {
  if (phonePin.value.length !== 4 || loading.value) return;
  errorMessage.value = "";
  loading.value = true;
  try {
    const res = await verifyPhoneCode({
      phone: phone.value.trim(),
      pin: phonePin.value,
      agreementsAccepted:
        !phoneNeedsAgreements.value ||
        (policyAccepted.value && privacyAccepted.value),
    });
    emit("authenticated", res);
    emit("close");
  } catch (err) {
    handleApiError(err);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div v-if="open" :class="authClasses.modalBackdrop" @click="emit('close')">
    <div :class="authClasses.modalGlassCard" @click.stop>
      <div :class="authClasses.modalHeaderRow">
        <div>
          <h2 :class="authClasses.modalTitle">{{ modalHeading }}</h2>
          <p :class="authClasses.modalSubtitle">{{ modalDescription }}</p>
        </div>
        <button
          type="button"
          aria-label="Закрыть окно входа"
          :class="authClasses.modalCloseButton"
          @click="emit('close')"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <!-- Переключатель основных режимов -->
      <div
        v-if="mode !== 'verify-email' && mode !== 'forgot-password'"
        :class="authClasses.modeTabsBar"
      >
        <button
          type="button"
          :class="
            mode === 'login-phone'
              ? authClasses.modeTabActive
              : authClasses.modeTabInactive
          "
          @click="switchMode('login-phone')"
        >
          Телефон
        </button>
        <button
          type="button"
          :class="
            mode === 'login-password'
              ? authClasses.modeTabActive
              : authClasses.modeTabInactive
          "
          @click="switchMode('login-password')"
        >
          По паролю
        </button>
        <button
          type="button"
          :class="
            mode === 'login-code'
              ? authClasses.modeTabActive
              : authClasses.modeTabInactive
          "
          @click="switchMode('login-code')"
        >
          Код на почту
        </button>
        <button
          type="button"
          :class="
            mode === 'register'
              ? authClasses.modeTabActive
              : authClasses.modeTabInactive
          "
          @click="switchMode('register')"
        >
          Регистрация
        </button>
      </div>

      <!-- Сообщения об ошибках / статусе отправки -->
      <div class="mt-4 space-y-2.5">
        <div v-if="errorMessage" :class="authClasses.alertErrorBox">
          <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{{ errorMessage }}</span>
        </div>

        <div v-if="infoMessage" :class="authClasses.alertSuccessBox">
          <CheckCircle2 class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{{ infoMessage }}</p>
        </div>
      </div>

      <!-- 0. Вход по номеру телефона (Telegram 0₽ / FlashCall / SMS) -->
      <form
        v-if="mode === 'login-phone'"
        :class="authClasses.formStack"
        @submit.prevent="
          phoneStage ? handleVerifyPhonePin() : handleRequestPhoneCode()
        "
      >
        <template v-if="!phoneStage">
          <div :class="authClasses.fieldGroup">
            <label for="auth-phone-input" :class="authClasses.fieldLabel">
              Номер телефона
            </label>
            <input
              id="auth-phone-input"
              v-model="phone"
              type="tel"
              required
              autocomplete="tel"
              placeholder="+7 999 123-45-67"
              :class="authClasses.fieldTextInput"
              @input="phoneNeedsAgreements = false"
            />
          </div>

          <div :class="authClasses.fieldGroup">
            <span :class="authClasses.fieldLabel">Способ получения 4 цифр</span>
            <div :class="authClasses.phoneChannelsGrid">
              <button
                type="button"
                :class="[
                  authClasses.phoneChannelCardBase,
                  phoneChannel === 'telegram'
                    ? authClasses.phoneChannelCardActive
                    : authClasses.phoneChannelCardInactive,
                ]"
                @click="phoneChannel = 'telegram'"
              >
                <div :class="authClasses.phoneChannelTitleRow">
                  <span class="inline-flex items-center gap-1">
                    <MessageCircle class="h-3.5 w-3.5" aria-hidden="true" />
                    Telegram
                  </span>
                  <span :class="authClasses.phoneChannelFreeTag">0 ₽</span>
                </div>
                <span :class="authClasses.phoneChannelCostHint">
                  {{
                    authStatus?.phone.telegramConfigured
                      ? "Бот активен"
                      : "Бот @BotFather"
                  }}
                </span>
              </button>

              <button
                type="button"
                :class="[
                  authClasses.phoneChannelCardBase,
                  phoneChannel === 'flashcall'
                    ? authClasses.phoneChannelCardActive
                    : authClasses.phoneChannelCardInactive,
                ]"
                @click="phoneChannel = 'flashcall'"
              >
                <div :class="authClasses.phoneChannelTitleRow">
                  <span class="inline-flex items-center gap-1">
                    <PhoneCall class="h-3.5 w-3.5" aria-hidden="true" />
                    Звонок
                  </span>
                  <span :class="authClasses.phoneChannelPaidTag">API</span>
                </div>
                <span :class="authClasses.phoneChannelCostHint">
                  {{
                    authStatus?.phone.flashcallConfigured
                      ? "uCaller / SMS.ru"
                      : "Нужен uCaller"
                  }}
                </span>
              </button>

              <button
                type="button"
                :class="[
                  authClasses.phoneChannelCardBase,
                  phoneChannel === 'sms'
                    ? authClasses.phoneChannelCardActive
                    : authClasses.phoneChannelCardInactive,
                ]"
                @click="phoneChannel = 'sms'"
              >
                <div :class="authClasses.phoneChannelTitleRow">
                  <span class="inline-flex items-center gap-1">
                    <Smartphone class="h-3.5 w-3.5" aria-hidden="true" />
                    SMS-код
                  </span>
                  <span :class="authClasses.phoneChannelPaidTag">API</span>
                </div>
                <span :class="authClasses.phoneChannelCostHint">
                  {{
                    authStatus?.phone.smsConfigured
                      ? "SMS.ru готов"
                      : "Нужен SMS.ru"
                  }}
                </span>
              </button>
            </div>
          </div>

          <div v-if="phoneNeedsAgreements" :class="authClasses.agreementsCard">
            <label :class="authClasses.agreementRowLabel">
              <input
                v-model="policyAccepted"
                type="checkbox"
                :class="authClasses.agreementCheckbox"
              />
              <span>
                Согласен с правилами сервиса «Падел Универсал» и политикой
                обработки данных
              </span>
            </label>
            <label :class="authClasses.agreementRowLabel">
              <input
                v-model="privacyAccepted"
                type="checkbox"
                :class="authClasses.agreementCheckbox"
              />
              <span>
                Подтверждаю согласие на получение одноразового кода для входа по
                моему номеру телефона
              </span>
            </label>
          </div>

          <button
            type="submit"
            :disabled="
              loading ||
              (phoneNeedsAgreements && (!policyAccepted || !privacyAccepted))
            "
            :class="authClasses.primarySubmitButton"
          >
            <span>
              {{
                loading
                  ? "Отправляем запрос..."
                  : phoneNeedsAgreements
                    ? "Подтвердить и получить код"
                    : "Получить 4-значный код"
              }}
            </span>
          </button>
        </template>

        <template v-else>
          <a
            v-if="phoneChannel === 'telegram' && phoneBotUrl"
            :href="phoneBotUrl"
            target="_blank"
            rel="noopener noreferrer"
            :class="authClasses.telegramActionButton"
          >
            <MessageCircle class="h-4 w-4" aria-hidden="true" />
            <span>Открыть Telegram-бота и подтвердить номер</span>
            <ExternalLink class="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <div :class="authClasses.fieldGroup">
            <label :class="authClasses.fieldLabel">
              {{
                phoneChannel === "flashcall"
                  ? "Последние 4 цифры входящего звонка"
                  : "4-значный код подтверждения"
              }}
            </label>
            <OtpCodeInput
              v-model="phonePin"
              :length="4"
              :disabled="loading"
              @complete="handleVerifyPhonePin"
            />
          </div>

          <div :class="authClasses.otpResendRow">
            <button
              type="button"
              :class="authClasses.secondaryTextButton"
              @click="phoneStage = false"
            >
              <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Другой номер или способ</span>
            </button>

            <button
              type="button"
              :disabled="cooldown > 0 || loading"
              :class="authClasses.otpResendButton"
              @click="handleRequestPhoneCode()"
            >
              {{
                cooldown > 0
                  ? `Повторно через ${cooldown} с`
                  : "Запросить ещё раз"
              }}
            </button>
          </div>

          <button
            type="submit"
            :disabled="loading || phonePin.length !== 4"
            :class="authClasses.primarySubmitButton"
          >
            <span>{{ loading ? "Проверяем..." : "Подтвердить и войти" }}</span>
          </button>
        </template>
      </form>

      <!-- 1. Вход по email и паролю -->
      <form
        v-else-if="mode === 'login-password'"
        :class="authClasses.formStack"
        @submit.prevent="handleLoginPassword"
      >
        <div :class="authClasses.fieldGroup">
          <label for="auth-login-email" :class="authClasses.fieldLabel">
            Электронная почта
          </label>
          <input
            id="auth-login-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="player@padel-universal.com"
            :class="authClasses.fieldTextInput"
          />
        </div>

        <div :class="authClasses.fieldGroup">
          <div :class="authClasses.fieldLabelRow">
            <label for="auth-login-password" :class="authClasses.fieldLabel">
              Пароль
            </label>
            <button
              type="button"
              :class="authClasses.inlineLinkButton"
              @click="switchMode('forgot-password')"
            >
              Забыли пароль?
            </button>
          </div>
          <div :class="authClasses.passwordFieldWrap">
            <input
              id="auth-login-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              autocomplete="current-password"
              placeholder="Введите пароль"
              :class="authClasses.passwordFieldInput"
            />
            <button
              type="button"
              :aria-label="showPassword ? 'Скрыть пароль' : 'Показать пароль'"
              :class="authClasses.passwordToggleButton"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="h-4 w-4" aria-hidden="true" />
              <Eye v-else class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading"
          :class="authClasses.primarySubmitButton"
        >
          <span>{{ loading ? "Входим..." : "Войти" }}</span>
        </button>
      </form>

      <!-- 2. Вход по 6-значному коду без пароля -->
      <form
        v-else-if="mode === 'login-code'"
        :class="authClasses.formStack"
        @submit.prevent="
          codeStage ? handleVerifyLoginCode() : handleRequestLoginCode()
        "
      >
        <div v-if="!codeStage" :class="authClasses.fieldGroup">
          <label for="auth-otp-email" :class="authClasses.fieldLabel">
            Электронная почта
          </label>
          <input
            id="auth-otp-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="player@padel-universal.com"
            :class="authClasses.fieldTextInput"
          />
          <p :class="authClasses.fieldHintText">
            Если аккаунта ещё нет, он создастся автоматически после ввода кода.
          </p>
        </div>

        <template v-else>
          <div :class="authClasses.fieldGroup">
            <label :class="authClasses.fieldLabel">6-значный код из письма</label>
            <OtpCodeInput
              v-model="otpCode"
              :disabled="loading"
              @complete="handleVerifyLoginCode"
            />
          </div>

          <div :class="authClasses.otpResendRow">
            <button
              type="button"
              :class="authClasses.secondaryTextButton"
              @click="codeStage = false"
            >
              <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Изменить почту</span>
            </button>

            <button
              type="button"
              :disabled="cooldown > 0 || loading"
              :class="authClasses.otpResendButton"
              @click="handleResendCurrentCode"
            >
              {{
                cooldown > 0
                  ? `Отправить снова через ${cooldown} с`
                  : "Отправить код повторно"
              }}
            </button>
          </div>
        </template>

        <button
          type="submit"
          :disabled="loading || (codeStage && otpCode.length !== 6)"
          :class="authClasses.primarySubmitButton"
        >
          <Mail v-if="!codeStage" class="h-4 w-4" aria-hidden="true" />
          <span>
            {{
              loading
                ? "Отправляем..."
                : codeStage
                  ? "Подтвердить и войти"
                  : "Получить 6-значный код"
            }}
          </span>
        </button>
      </form>

      <!-- 3. Регистрация нового аккаунта -->
      <form
        v-else-if="mode === 'register'"
        :class="authClasses.formStack"
        @submit.prevent="handleRegister"
      >
        <div :class="authClasses.fieldGroup">
          <label for="auth-reg-name" :class="authClasses.fieldLabel">
            Имя или позывной (необязательно)
          </label>
          <input
            id="auth-reg-name"
            v-model="displayName"
            type="text"
            maxlength="36"
            autocomplete="nickname"
            placeholder="Например, Виктор"
            :class="authClasses.fieldTextInput"
          />
        </div>

        <div :class="authClasses.fieldGroup">
          <label for="auth-reg-email" :class="authClasses.fieldLabel">
            Электронная почта
          </label>
          <input
            id="auth-reg-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="player@padel-universal.com"
            :class="authClasses.fieldTextInput"
          />
        </div>

        <div :class="authClasses.fieldGroup">
          <label for="auth-reg-password" :class="authClasses.fieldLabel">
            Пароль (минимум 8 символов)
          </label>
          <div :class="authClasses.passwordFieldWrap">
            <input
              id="auth-reg-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              minlength="8"
              autocomplete="new-password"
              placeholder="Придумайте надёжный пароль"
              :class="authClasses.passwordFieldInput"
            />
            <button
              type="button"
              :aria-label="showPassword ? 'Скрыть пароль' : 'Показать пароль'"
              :class="authClasses.passwordToggleButton"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="h-4 w-4" aria-hidden="true" />
              <Eye v-else class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading"
          :class="authClasses.primarySubmitButton"
        >
          <span>
            {{ loading ? "Отправляем код..." : "Создать аккаунт и получить код" }}
          </span>
        </button>
      </form>

      <!-- 4. Подтверждение почты 6-значным кодом после регистрации -->
      <form
        v-else-if="mode === 'verify-email'"
        :class="authClasses.formStack"
        @submit.prevent="handleVerifyRegisterCode"
      >
        <div :class="authClasses.fieldGroup">
          <label :class="authClasses.fieldLabel">6-значный код подтверждения</label>
          <OtpCodeInput
            v-model="otpCode"
            :disabled="loading"
            @complete="handleVerifyRegisterCode"
          />
        </div>

        <div :class="authClasses.otpResendRow">
          <button
            type="button"
            :class="authClasses.secondaryTextButton"
            @click="switchMode('register')"
          >
            <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Назад к регистрации</span>
          </button>

          <button
            type="button"
            :disabled="cooldown > 0 || loading"
            :class="authClasses.otpResendButton"
            @click="handleResendCurrentCode"
          >
            {{
              cooldown > 0
                ? `Повторно через ${cooldown} с`
                : "Отправить код повторно"
            }}
          </button>
        </div>

        <button
          type="submit"
          :disabled="loading || otpCode.length !== 6"
          :class="authClasses.primarySubmitButton"
        >
          <span>{{ loading ? "Проверяем..." : "Подтвердить почту" }}</span>
        </button>
      </form>

      <!-- 5. Восстановление доступа через 6-значный код -->
      <form
        v-else-if="mode === 'forgot-password'"
        :class="authClasses.formStack"
        @submit.prevent="
          codeStage ? handleConfirmPasswordReset() : handleRequestResetCode()
        "
      >
        <div v-if="!codeStage" :class="authClasses.fieldGroup">
          <label for="auth-reset-email" :class="authClasses.fieldLabel">
            Электронная почта аккаунта
          </label>
          <input
            id="auth-reset-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="player@padel-universal.com"
            :class="authClasses.fieldTextInput"
          />
        </div>

        <template v-else>
          <div :class="authClasses.fieldGroup">
            <label :class="authClasses.fieldLabel">6-значный код восстановления</label>
            <OtpCodeInput v-model="otpCode" :disabled="loading" />
          </div>

          <div :class="authClasses.fieldGroup">
            <label for="auth-reset-newpass" :class="authClasses.fieldLabel">
              Новый пароль (минимум 8 символов)
            </label>
            <div :class="authClasses.passwordFieldWrap">
              <input
                id="auth-reset-newpass"
                v-model="newPassword"
                :type="showPassword ? 'text' : 'password'"
                required
                minlength="8"
                autocomplete="new-password"
                placeholder="Введите новый пароль"
                :class="authClasses.passwordFieldInput"
              />
              <button
                type="button"
                :aria-label="showPassword ? 'Скрыть пароль' : 'Показать пароль'"
                :class="authClasses.passwordToggleButton"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" aria-hidden="true" />
                <Eye v-else class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div :class="authClasses.otpResendRow">
            <button
              type="button"
              :class="authClasses.secondaryTextButton"
              @click="codeStage = false"
            >
              <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Другая почта</span>
            </button>

            <button
              type="button"
              :disabled="cooldown > 0 || loading"
              :class="authClasses.otpResendButton"
              @click="handleResendCurrentCode"
            >
              {{
                cooldown > 0
                  ? `Повторно через ${cooldown} с`
                  : "Отправить код повторно"
              }}
            </button>
          </div>
        </template>

        <button
          type="submit"
          :disabled="
            loading ||
            (codeStage && (otpCode.length !== 6 || newPassword.length < 8))
          "
          :class="authClasses.primarySubmitButton"
        >
          <KeyRound class="h-4 w-4" aria-hidden="true" />
          <span>
            {{
              loading
                ? "Обрабатываем..."
                : codeStage
                  ? "Сменить пароль и войти"
                  : "Отправить 6-значный код"
            }}
          </span>
        </button>

        <div class="text-center">
          <button
            type="button"
            :class="authClasses.secondaryTextButton"
            @click="switchMode('login-password')"
          >
            <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Вернуться ко входу</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
