<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import {
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastRoot,
  ToastTitle,
  ToastViewport
} from 'reka-ui'
import { useTimestamp } from '@vueuse/core'
import { computed } from 'vue'
import { formatRelativeAge } from '../shared/runtime/time'
import {
  dismissUpdate,
  reloadForUpdate,
  updateAvailable,
  updateCommit,
  updateUpdatedAt
} from '../shared/runtime/update'

const now = useTimestamp({ interval: 30_000 })
const updateAge = computed(() => {
  const updatedAt = updateUpdatedAt.value
  return updatedAt ? formatRelativeAge(updatedAt, now.value) : null
})

const open = computed({
  get: () => updateAvailable.value,
  set: (value) => {
    if (!value) dismissUpdate()
  }
})
</script>

<template>
  <ToastProvider :duration="0" swipe-direction="right">
    <ToastViewport class="update-toast-viewport" label="Update notifications">
      <ToastRoot v-model:open="open" type="background" class="update-toast">
        <div class="update-toast-copy">
          <ToastTitle class="update-toast-title">Update available</ToastTitle>
          <ToastDescription class="update-toast-description">
            <template v-if="updateAge">
              Wotaku has been updated
              <template v-if="updateCommit"
                ><a
                  :href="`https://github.com/wotakumoe/Wotaku/commit/${updateCommit}`"
                  class="update-toast-commit"
                  target="_blank"
                  rel="noopener noreferrer"
                  >{{ updateAge }}</a
                >. Refresh to get it.</template
              >
              <template v-else>{{ updateAge }}. Refresh to get it.</template>
            </template>
            <template v-else
              >A newer version of Wotaku is ready. Refresh to get it.</template
            >
          </ToastDescription>
        </div>
        <div class="update-toast-actions">
          <ToastAction
            alt-text="Refresh Wotaku to the latest version"
            :close-on-click="false"
            class="update-toast-reload"
            @click="reloadForUpdate"
          >
            Refresh
          </ToastAction>
          <ToastClose class="update-toast-dismiss">Not now</ToastClose>
        </div>
      </ToastRoot>
    </ToastViewport>
  </ToastProvider>
</template>

<style>
.update-toast-viewport {
  position: fixed;
  right: max(16px, env(safe-area-inset-right));
  bottom: max(16px, env(safe-area-inset-bottom));
  z-index: 9999;
  display: flex;
  flex-direction: column;
  width: min(360px, calc(100vw - 32px));
  margin: 0;
  padding: 0;
  list-style: none;
  outline: none;
}

.update-toast {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 2px solid #3d3d3d;
  border-radius: 12px;
  background-color: var(--wotaku-c-bg-elv);
  box-shadow: var(--wotaku-shadow-3);
  color: var(--wotaku-c-text-1);
}

.update-toast-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.update-toast-title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
}

.update-toast-description {
  font-size: 13px;
  line-height: 1.5;
  color: var(--wotaku-c-text-2);
}

.update-toast-commit {
  color: inherit;
  text-decoration-line: underline;
  text-decoration-style: dashed;
  text-underline-offset: 3px;
  transition: color 0.2s;
}

.update-toast-commit:hover {
  color: var(--wotaku-c-text-1);
}

.update-toast-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.update-toast-dismiss,
.update-toast-reload {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  transition:
    background-color 0.2s,
    filter 0.2s;
}

.update-toast-dismiss {
  border: 2px solid #3d3d3d;
  background-color: transparent;
  color: var(--wotaku-c-text-1);
}

.update-toast-dismiss:hover {
  background-color: var(--wotaku-c-bg-soft);
}

.update-toast-reload {
  border: 1px solid var(--wotaku-c-brand-1);
  background-color: var(--wotaku-c-brand-1);
  color: #fff;
}

.update-toast-reload:hover {
  filter: brightness(1.1);
}

.dark .update-toast-reload {
  color: #000;
}

.update-toast-dismiss:focus-visible,
.update-toast-reload:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
}

@media (max-width: 767px) {
  .update-toast-viewport {
    right: 16px;
    left: 16px;
    bottom: calc(88px + env(safe-area-inset-bottom));
    width: auto;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .update-toast[data-state='open'] {
    animation: update-toast-in 200ms ease-out;
  }

  .update-toast[data-state='closed'] {
    animation: update-toast-out 180ms ease-in;
  }
}

@keyframes update-toast-in {
  from {
    opacity: 0;
    transform: translateX(calc(100% + 24px));
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes update-toast-out {
  from {
    opacity: 1;
    transform: translateX(0);
  }

  to {
    opacity: 0;
    transform: translateX(calc(100% + 24px));
  }
}
</style>
