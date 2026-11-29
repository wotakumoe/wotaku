<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'

defineProps<{ title?: string }>()

const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const popperId = useId()

function restoreTriggerFocus() {
  if (document.getElementById(popperId)?.contains(document.activeElement))
    trigger.value?.focus({ preventScroll: true })
}
</script>

<template>
  <VTooltip :aria-id="popperId" theme="wotaku-tooltip" @hide="restoreTriggerFocus">
    <template #default="{ hide, shown }">
      <button
        ref="trigger"
        type="button"
        :aria-label="title ? `More information about ${title}` : 'More information'"
        :aria-expanded="shown"
        class="size-3 p-0 select-none font-bold cursor-pointer"
        style="color: var(--wotaku-custom-block-tip-text)"
        @keydown.esc="hide()"
      >
        <span class="i-lucide-info" aria-hidden="true" />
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
.v-popper__popper {
  --uno: z-9999;
}

.v-popper {
  display: inline-flex !important;
  vertical-align: -0.125em;
}

.v-popper__popper .content ol {
  list-style: decimal !important;
}

.v-popper__popper .content ul {
  --uno: ml-4;
  color: var(--wotaku-c-text-2);
  list-style: disc !important;
}

.v-popper__popper .content table {
  width: 100%;
  border-collapse: collapse;
  background-color: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-text-1);
  --uno: text-sm;
}

.v-popper__popper .content thead th {
  background-color: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-text-1);
  font-weight: 600;
  padding: 6px 8px;
  border-bottom: 1px solid var(--wotaku-c-divider);
}

.v-popper__popper .content tbody td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--wotaku-c-divider);
}
</style>
