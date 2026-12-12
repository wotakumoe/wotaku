<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import MobileSheet from '../MobileSheet.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    mobile: boolean
    title?: string
    label?: string
    returnFocus?: HTMLElement | null
  }>(),
  {
    title: 'Customize Cards',
    label: 'Customize cards',
    returnFocus: null
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const dialog = ref<HTMLDialogElement | null>(null)
const panelEl = ref<HTMLElement | null>(null)
let previousOverflow = ''

const sheetOpen = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})

function close() {
  emit('update:open', false)
}

function onOpenAutoFocus(event: Event) {
  // Keep focus on the panel so the search field isn't selected on open.
  event.preventDefault()
  panelEl.value?.focus({ preventScroll: true })
}

watch(
  () => props.open,
  async (open) => {
    if (props.mobile) return

    if (open) {
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = previousOverflow
    }

    await nextTick()

    if (open) {
      dialog.value?.showModal()
      panelEl.value?.focus({ preventScroll: true })
    } else {
      dialog.value?.close()
    }
  }
)

// A breakpoint change swaps wrappers; closing avoids two live modals.
watch(
  () => props.mobile,
  () => close()
)

onUnmounted(() => {
  if (!props.mobile && props.open) document.body.style.overflow = previousOverflow
})
</script>

<template>
  <Teleport v-if="!mobile" to="body">
    <dialog
      ref="dialog"
      class="backdrop"
      :aria-label="label"
      @click.self="close"
      @cancel.prevent="close"
      @close="close"
    >
      <Transition name="cards-slide-up" appear>
        <div v-if="open" ref="panelEl" class="panel" tabindex="-1">
          <slot />
        </div>
      </Transition>
      <slot name="overlay" />
    </dialog>
  </Teleport>

  <MobileSheet
    v-if="mobile"
    v-model:open="sheetOpen"
    :title="title"
    flush
    body-class="home-cards-sheet-body"
    :return-focus="returnFocus"
    @open-auto-focus="onOpenAutoFocus"
  >
    <div ref="panelEl" class="panel panel--sheet" tabindex="-1">
      <slot />
    </div>
  </MobileSheet>

  <Teleport v-if="mobile" to="body">
    <slot name="overlay" />
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  align-items: center;
  justify-content: center;
  background: transparent;
  overscroll-behavior: none;
}

.backdrop[open] {
  display: flex;
}

.backdrop::backdrop {
  background: rgba(0, 0, 0, 0.5);
}

.panel {
  width: min(520px, calc(100vw - 32px));
  max-height: 85dvh;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  border: 1px solid var(--wotaku-c-divider);
  box-shadow: var(--wotaku-shadow-3);
  background: var(--wotaku-c-bg);
  outline: none;
}

@media (min-width: 768px) {
  .panel {
    width: min(720px, calc(100vw - 32px));
  }
}

@media (min-width: 960px) {
  .panel {
    width: min(940px, calc(100vw - 32px));
  }
}

.panel--sheet {
  flex: 1;
  min-height: 0;
  width: 100%;
  max-height: none;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  background: transparent;
}

:global(.home-cards-sheet-body) {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.cards-slide-up-enter-active {
  transition:
    transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.2s ease;
}
.cards-slide-up-leave-active {
  transition:
    transform 0.2s ease,
    opacity 0.15s ease;
}
.cards-slide-up-enter-from {
  transform: translateY(20px);
  opacity: 0;
}
.cards-slide-up-leave-to {
  transform: translateY(10px);
  opacity: 0;
}

:global(html.effects-disabled) .cards-slide-up-enter-active,
:global(html.effects-disabled) .cards-slide-up-leave-active {
  transition: none;
}

@media (prefers-reduced-motion: reduce) {
  .cards-slide-up-enter-from,
  .cards-slide-up-leave-to {
    transform: none;
  }
}
</style>
