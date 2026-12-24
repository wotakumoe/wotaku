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
let overflowLocked = false
let shown = false

const sheetOpen = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})

function close() {
  emit('update:open', false)
}

function onOpenAutoFocus(event: Event) {
  // Keep focus on the panel, not the search input.
  event.preventDefault()
  panelEl.value?.focus({ preventScroll: true })
}

watch(
  () => props.open,
  async (open) => {
    if (props.mobile || typeof document === 'undefined') return

    if (open) {
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      overflowLocked = true
    } else if (overflowLocked) {
      document.body.style.overflow = previousOverflow
      overflowLocked = false
    }

    await nextTick()

    if (props.mobile || typeof document === 'undefined') return

    if (open) {
      if (!shown) {
        dialog.value?.showModal()
        shown = true
      }
      panelEl.value?.focus({ preventScroll: true })
    } else if (shown) {
      dialog.value?.close()
      shown = false
    }
  },
  { immediate: true }
)

// Close before switching wrappers.
watch(
  () => props.mobile,
  () => close()
)

onUnmounted(() => {
  if (!props.mobile && overflowLocked) {
    document.body.style.overflow = previousOverflow
    overflowLocked = false
  }
})
</script>

<template>
  <Teleport v-if="!mobile" to="body">
    <dialog
      ref="dialog"
      class="backdrop home-cards-panel-dialog"
      data-home-customizer
      :aria-label="label"
      @click.self="close"
      @cancel.prevent="close"
      @close="close"
    >
      <Transition name="cards-slide-up" appear>
        <div
          v-if="open"
          ref="panelEl"
          class="panel home-cards-panel-panel"
          data-home-customizer
          tabindex="-1"
        >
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
    <div
      ref="panelEl"
      class="panel panel--sheet home-cards-panel-panel"
      data-home-customizer
      tabindex="-1"
    >
      <slot />
    </div>
  </MobileSheet>

  <Teleport v-if="mobile" to="body">
    <slot name="overlay" />
  </Teleport>
</template>
