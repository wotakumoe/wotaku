<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core'
import { computed, ref, useId, useTemplateRef } from 'vue'

import MobileSheet from './MobileSheet.vue'

defineProps<{ title?: string }>()

const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 959px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const popperId = useId()
const sheetOpen = ref(false)

function restoreTriggerFocus() {
  if (document.getElementById(popperId)?.contains(document.activeElement))
    trigger.value?.focus({ preventScroll: true })
}
</script>

<template>
  <span v-if="isMobile" class="tooltip-mobile">
    <button
      ref="trigger"
      type="button"
      :aria-label="title ? `More information about ${title}` : 'More information'"
      :aria-expanded="sheetOpen"
      aria-haspopup="dialog"
      class="icon-tip p-0 select-none font-bold cursor-pointer"
      data-tip="More info"
      style="color: var(--wotaku-c-brand-1)"
      @click="sheetOpen = !sheetOpen"
    >
      <span class="i-hugeicons:info" aria-hidden="true" />
    </button>
    <MobileSheet
      v-model:open="sheetOpen"
      :title="title || 'Info'"
      :return-focus="trigger"
      fit-content
    >
      <div class="content text-sm">
        <slot />
      </div>
    </MobileSheet>
  </span>
  <VTooltip v-else :aria-id="popperId" theme="wotaku-tooltip" @hide="restoreTriggerFocus">
    <template #default="{ hide, shown }">
      <button
        ref="trigger"
        type="button"
        :aria-label="title ? `More information about ${title}` : 'More information'"
        :aria-expanded="shown"
        class="icon-tip p-0 select-none font-bold cursor-pointer"
        data-tip="More info"
        style="color: var(--wotaku-c-brand-1)"
        @keydown.esc="hide()"
      >
        <span class="i-hugeicons:info" aria-hidden="true" />
      </button>
    </template>

    <template #popper>
      <div
        class="border-$wotaku-c-divider bg-$wotaku-c-bg-alt b-rd-4 max-w-md max-h-md border-2 border-solid p-4 transition-all"
      >
        <h3
          class="text-$wotaku-c-text-1 mb-2 text-lg font-semibold"
          v-text="title || 'Info'"
        />
        <div class="text-$wotaku-c-text-2 text-sm content">
          <slot />
        </div>
      </div>
    </template>
  </VTooltip>
</template>

<style>
.tooltip-mobile {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  vertical-align: middle;
}

.v-popper__popper {
  --uno: z-9999;
}

.v-popper.v-popper--theme-wotaku-tooltip {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  line-height: 1;
  vertical-align: middle;
}

.v-popper__popper .content ol,
.mobile-sheet-card .content ol {
  list-style: decimal !important;
}

.v-popper__popper .content ul,
.mobile-sheet-card .content ul {
  --uno: ml-4;
  color: var(--wotaku-c-text-2);
  list-style: disc !important;
}

.v-popper__popper .content table,
.mobile-sheet-card .content table {
  width: 100%;
  border-collapse: collapse;
  background-color: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-text-1);
  --uno: text-sm;
}

.v-popper__popper .content thead th,
.mobile-sheet-card .content thead th {
  background-color: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-text-1);
  font-weight: 600;
  padding: 6px 8px;
  border-bottom: 1px solid var(--wotaku-c-divider);
}

.v-popper__popper .content tbody td,
.mobile-sheet-card .content tbody td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--wotaku-c-divider);
}
</style>
