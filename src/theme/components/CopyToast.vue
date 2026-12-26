<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { ToastDescription, ToastProvider, ToastRoot, ToastViewport } from 'reka-ui'
import { computed } from 'vue'
import { copyToastState } from '../shared/copy-toast'

const open = computed({
  get: () => copyToastState.open,
  set: (value: boolean) => {
    copyToastState.open = value
  }
})
</script>

<template>
  <ToastProvider :duration="2400" swipe-direction="right">
    <ToastViewport class="copy-toast-viewport" label="Copy notifications">
      <ToastRoot
        v-if="copyToastState.id"
        :key="copyToastState.id"
        v-model:open="open"
        type="background"
        class="copy-toast"
      >
        <span
          class="i-hugeicons:checkmark-circle-02 copy-toast-icon"
          aria-hidden="true"
        />
        <ToastDescription class="copy-toast-message">
          {{ copyToastState.message }}
        </ToastDescription>
      </ToastRoot>
    </ToastViewport>
  </ToastProvider>
</template>

<style>
.copy-toast-viewport {
  position: fixed;
  right: max(16px, env(safe-area-inset-right));
  bottom: max(16px, env(safe-area-inset-bottom));
  z-index: 10000;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  width: min(320px, calc(100vw - 32px));
  margin: 0;
  padding: 0;
  list-style: none;
  outline: none;
}

.copy-toast {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border: 2px solid var(--wotaku-c-brand-soft);
  border-radius: 12px;
  background-color: var(--wotaku-c-bg-elv);
  box-shadow: var(--wotaku-shadow-3);
  color: var(--wotaku-c-text-1);
}

.copy-toast-icon {
  flex: none;
  width: 18px;
  height: 18px;
  color: var(--wotaku-c-brand-1);
}

.copy-toast-message {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
}

@media (max-width: 767px) {
  .copy-toast-viewport {
    right: 16px;
    left: 16px;
    bottom: calc(88px + env(safe-area-inset-bottom));
    width: auto;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .copy-toast[data-state='open'] {
    animation: copy-toast-in 180ms ease-out;
  }

  .copy-toast[data-state='closed'] {
    animation: copy-toast-out 150ms ease-in;
  }
}

@keyframes copy-toast-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }

  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes copy-toast-out {
  from {
    opacity: 1;
    transform: translateY(0) scale(1);
  }

  to {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
}
</style>
