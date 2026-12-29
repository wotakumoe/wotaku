<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useLibrarySizes } from '../composables/use-library-sizes'

const STATUS_TICK_MS = 1500

const { refreshing, refreshFailed, updatedAt, refresh } = useLibrarySizes()

const ticked = ref(false)
let tickTimer: ReturnType<typeof setTimeout> | undefined

onUnmounted(() => {
  if (tickTimer) clearTimeout(tickTimer)
})

async function onClick() {
  if (refreshing.value) return

  ticked.value = false

  if (tickTimer) clearTimeout(tickTimer)

  if (await refresh()) {
    ticked.value = true
    tickTimer = setTimeout(() => {
      ticked.value = false
    }, STATUS_TICK_MS)
  }
}

const busy = computed(() => refreshing.value)
const failed = computed(() => !busy.value && !ticked.value && refreshFailed.value)

const icon = computed(() => {
  if (busy.value) return 'i-hugeicons:loader-circle'
  if (failed.value) return 'i-hugeicons:x'
  if (ticked.value) return 'i-hugeicons:check'
  return 'i-hugeicons:refresh-cw'
})

const statusTitle = computed(() => {
  if (busy.value) return 'Refreshing library sizes…'
  if (failed.value) return 'Refresh failed — click to retry'
  if (ticked.value) return 'Library sizes refreshed'
  if (updatedAt.value) {
    return `Library sizes refreshed at ${new Date(updatedAt.value).toLocaleTimeString()}`
  }
  return 'Refresh library sizes'
})
</script>

<template>
  <button
    type="button"
    class="library-refresh"
    :class="{
      spinning: busy,
      'is-failed': failed,
      'is-ok': !busy && !failed && ticked
    }"
    :disabled="busy"
    :title="statusTitle"
    aria-label="Refresh library sizes"
    @click.stop="onClick"
  >
    <span :class="icon" aria-hidden="true" />
  </button>
</template>

<style scoped>
.library-refresh {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin-left: 4px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  vertical-align: middle;
  opacity: 0.55;
  cursor: pointer;
  transition:
    opacity 0.25s,
    color 0.25s;
}

.library-refresh:hover:not(:disabled) {
  opacity: 1;
}

.library-refresh:disabled {
  cursor: default;
}

.library-refresh:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 1px;
}

.library-refresh span {
  font-size: 14px;
}

.library-refresh.spinning span {
  animation: library-refresh-spin 1s linear infinite;
}

.library-refresh.is-failed {
  color: var(--wotaku-c-red-2, #e5484d);
  opacity: 1;
}

.library-refresh.is-ok {
  color: var(--wotaku-c-green-1, #3dd68c);
  opacity: 1;
}

@keyframes library-refresh-spin {
  to {
    transform: rotate(360deg);
  }
}

html.effects-disabled .library-refresh.spinning span {
  animation: none;
}
</style>
