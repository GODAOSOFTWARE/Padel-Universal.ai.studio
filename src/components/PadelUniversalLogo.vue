<script setup lang="ts">
import { logoClasses } from "../styles/uiClasses";

withDefaults(
  defineProps<{
    compact?: boolean;
  }>(),
  {
    compact: false,
  },
);
</script>

<template>
  <span :class="logoClasses.wrapper">
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      :class="compact ? logoClasses.iconCompact : logoClasses.iconDefault"
    >
      <path
        d="M37 9C49.5 11.5 57 22.5 56 35C55 46.5 46 55 34.5 56.5"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linecap="round"
      />
      <path
        d="M38 14C47 16.5 52 25 51.2 34.5"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
        opacity="0.85"
      />
      <path
        d="M39 18.5C45 20.8 48.2 26.8 47.6 33.5"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        opacity="0.65"
      />
      <ellipse
        cx="30"
        cy="15.5"
        rx="6.2"
        ry="7.8"
        transform="rotate(-14 30 15.5)"
        fill="currentColor"
      />
      <circle cx="28.2" cy="13.2" r="0.85" fill="#070b14" />
      <circle cx="31.3" cy="12.6" r="0.85" fill="#070b14" />
      <circle cx="28.9" cy="16" r="0.85" fill="#070b14" />
      <circle cx="32" cy="15.4" r="0.85" fill="#070b14" />
      <circle cx="29.6" cy="18.7" r="0.85" fill="#070b14" />
      <path
        d="M31.5 22.8L33 27.5"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
      />
      <circle cx="25.5" cy="24.5" r="3.4" fill="currentColor" />
      <path
        d="M23.5 28.5C20 29 15.5 31.2 10.5 32.5C9.4 32.8 9.2 34.4 10.5 34.6C15.5 35.1 19.6 34.4 22.6 33.5L22.2 42.5L19.5 52.8C19.1 54.1 20.6 55 21.6 54L26.2 45.8L32.6 50.2C33.8 51 35.2 49.8 34.6 48.5L30.8 40.8L30.6 33.2L34.2 28.2C34.9 27.2 33.8 25.9 32.6 26.5L28.8 29.8L23.5 28.5Z"
        fill="currentColor"
      />
    </svg>

    <span
      :class="[
        logoClasses.wordmarkBase,
        compact ? logoClasses.wordmarkCompact : logoClasses.wordmarkDefault,
      ]"
    >
      Падел Универсал
    </span>
  </span>
</template>
