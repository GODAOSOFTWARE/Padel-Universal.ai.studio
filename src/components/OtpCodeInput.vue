<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { authClasses } from "../styles/uiClasses";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    length?: 4 | 6;
    disabled?: boolean;
    autoFocus?: boolean;
  }>(),
  {
    length: 6,
    disabled: false,
    autoFocus: true,
  },
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
  (e: "complete", value: string): void;
}>();

const inputRefs = ref<Array<HTMLInputElement | null>>([]);

const digits = computed(() => {
  const clean = props.modelValue.replace(/\D/g, "").slice(0, props.length);
  return Array.from({ length: props.length }, (_, i) => clean[i] ?? "");
});

watch(
  () => props.autoFocus,
  (focus) => {
    if (focus) {
      nextTick(() => {
        inputRefs.value[0]?.focus();
      });
    }
  },
  { immediate: true },
);

function setDigitRef(el: unknown, idx: number) {
  inputRefs.value[idx] = el as HTMLInputElement | null;
}

function updateDigits(nextArr: string[]) {
  const joined = nextArr.join("").slice(0, props.length);
  emit("update:modelValue", joined);
  if (joined.length === props.length) {
    emit("complete", joined);
  }
}

function handleInput(idx: number, event: Event) {
  const target = event.target as HTMLInputElement;
  const onlyDigits = target.value.replace(/\D/g, "");

  if (!onlyDigits) {
    const next = [...digits.value];
    next[idx] = "";
    updateDigits(next);
    return;
  }

  const next = [...digits.value];
  const lastIndex = props.length - 1;
  if (onlyDigits.length > 1) {
    for (
      let offset = 0;
      offset < onlyDigits.length && idx + offset < props.length;
      offset += 1
    ) {
      next[idx + offset] = onlyDigits[offset];
    }
    const focusIndex = Math.min(lastIndex, idx + onlyDigits.length);
    updateDigits(next);
    nextTick(() => inputRefs.value[focusIndex]?.focus());
    return;
  }

  next[idx] = onlyDigits[0];
  target.value = onlyDigits[0];
  updateDigits(next);
  if (idx < lastIndex) {
    nextTick(() => inputRefs.value[idx + 1]?.focus());
  }
}

function handleKeyDown(idx: number, event: KeyboardEvent) {
  const lastIndex = props.length - 1;
  if (event.key === "Backspace") {
    if (digits.value[idx]) {
      const next = [...digits.value];
      next[idx] = "";
      updateDigits(next);
    } else if (idx > 0) {
      const next = [...digits.value];
      next[idx - 1] = "";
      updateDigits(next);
      nextTick(() => inputRefs.value[idx - 1]?.focus());
    }
    event.preventDefault();
  } else if (event.key === "ArrowLeft" && idx > 0) {
    inputRefs.value[idx - 1]?.focus();
    event.preventDefault();
  } else if (event.key === "ArrowRight" && idx < lastIndex) {
    inputRefs.value[idx + 1]?.focus();
    event.preventDefault();
  }
}

function handlePaste(idx: number, event: ClipboardEvent) {
  const pasted = event.clipboardData?.getData("text") ?? "";
  const clean = pasted.replace(/\D/g, "").slice(0, props.length);
  if (!clean) return;
  event.preventDefault();

  const next = [...digits.value];
  const start = clean.length === props.length ? 0 : idx;
  for (let i = 0; i < clean.length && start + i < props.length; i += 1) {
    next[start + i] = clean[i];
  }
  updateDigits(next);
  const focusIdx = Math.min(props.length - 1, start + clean.length - 1);
  nextTick(() => inputRefs.value[focusIdx]?.focus());
}
</script>

<template>
  <div
    :class="length === 4 ? authClasses.otpGrid4 : authClasses.otpGrid"
    role="group"
    :aria-label="`${length}-значный код`"
  >
    <input
      v-for="(digit, idx) in digits"
      :key="idx"
      :ref="(el) => setDigitRef(el, idx)"
      type="text"
      inputmode="numeric"
      :maxlength="length"
      autocomplete="one-time-code"
      :aria-label="`Цифра ${idx + 1} из ${length}`"
      :value="digit"
      :disabled="disabled"
      :class="authClasses.otpDigitInput"
      @input="handleInput(idx, $event)"
      @keydown="handleKeyDown(idx, $event)"
      @paste="handlePaste(idx, $event)"
      @focus="($event.target as HTMLInputElement).select()"
    />
  </div>
</template>
