<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import MobileSheet from '../MobileSheet.vue'
import SettingsSegmentedField from '../settings/SettingsSegmentedField.vue'

const props = defineProps<{ modelValue: boolean; bigSwatches?: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:big-swatches': [value: boolean]
}>()

const rootRef = ref<HTMLElement>()
const btnRef = ref<HTMLElement>()
const menuRef = ref<HTMLElement>()
const open = ref(false)
const menuStyle = ref<Record<string, string>>({})
const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 767px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)
let raf = 0

function updatePosition() {
  if (!btnRef.value) return

  const viewportMargin = 12
  const menuWidth = menuRef.value?.offsetWidth ?? 260
  const btnRect = btnRef.value.getBoundingClientRect()
  const maxLeft = Math.max(viewportMargin, window.innerWidth - viewportMargin - menuWidth)
  const left = Math.min(Math.max(btnRect.right - menuWidth, viewportMargin), maxLeft)
  const maxTop = Math.max(viewportMargin, window.innerHeight - viewportMargin)
  const top = Math.min(btnRect.bottom + 6, maxTop)
  menuStyle.value = { top: `${top}px`, left: `${left}px` }
}

function toggle() {
  open.value = !open.value

  if (open.value && !isMobile.value) void nextTick(updatePosition)
}

function onDocClick(e: MouseEvent) {
  if (isMobile.value) return
  const target = e.target as Node

  if (
    rootRef.value &&
    !rootRef.value.contains(target) &&
    menuRef.value &&
    !menuRef.value.contains(target)
  ) {
    open.value = false
  }
}

function onReposition() {
  if (isMobile.value || !open.value || raf) return

  raf = requestAnimationFrame(() => {
    raf = 0
    updatePosition()
  })
}

function onSheetOpenAutoFocus(event: Event) {
  event.preventDefault()
  void nextTick(() => {
    const sheet = document.getElementById('theme-settings-sheet')
    const target =
      sheet?.querySelector<HTMLElement>('.segmented-control__option') ??
      sheet?.querySelector<HTMLElement>('.mobile-sheet-body button:not(:disabled)')
    target?.focus({ preventScroll: true })
  })
}

onMounted(() => {
  document.addEventListener('click', onDocClick, true)
  window.addEventListener('resize', onReposition, { passive: true })
  window.addEventListener('scroll', onReposition, {
    capture: true,
    passive: true
  })
})

onUnmounted(() => {
  document.removeEventListener('click', onDocClick, true)
  window.removeEventListener('resize', onReposition)
  window.removeEventListener('scroll', onReposition, true)

  if (raf) cancelAnimationFrame(raf)
})

const options = [
  {
    value: 'main',
    label: 'MAIN',
    title: 'Main',
    ariaLabel: 'Main colors only'
  },
  {
    value: 'all',
    label: 'ALL',
    title: 'All',
    ariaLabel: 'All colors'
  }
]

const bigOptions = [
  {
    value: 'on',
    label: 'ON',
    title: 'On',
    ariaLabel: 'Big swatches on'
  },
  {
    value: 'off',
    label: 'OFF',
    title: 'Off',
    ariaLabel: 'Big swatches off'
  }
]

const swatchMode = computed({
  get: () => (props.modelValue ? 'main' : 'all'),
  set: (value: string) => emit('update:modelValue', value === 'main')
})

const bigMode = computed({
  get: () => (props.bigSwatches ? 'on' : 'off'),
  set: (value: string) => emit('update:big-swatches', value === 'on')
})
</script>

<template>
  <div ref="rootRef" class="theme-settings">
    <button
      ref="btnRef"
      type="button"
      class="theme-settings-btn"
      :aria-haspopup="isMobile ? 'dialog' : 'true'"
      :aria-expanded="open"
      aria-label="Filters"
      @click="toggle"
    >
      <span class="i-hugeicons:cog" />
    </button>

    <MobileSheet
      v-if="isMobile"
      id="theme-settings-sheet"
      v-model:open="open"
      title="Filters"
      :return-focus="btnRef"
      fit-content
      :initial-snap-point="0.85"
      body-class="theme-settings-sheet-body"
      @open-auto-focus="onSheetOpenAutoFocus"
    >
      <template #title-extra>
        <button
          type="button"
          class="filter-sheet-close"
          aria-label="Close filters"
          @click="open = false"
        >
          <span class="i-hugeicons:cancel-01" aria-hidden="true" />
        </button>
      </template>
      <div class="theme-settings-fields">
        <SettingsSegmentedField
          v-model="swatchMode"
          title="Swatches"
          icon="i-hugeicons:palette"
          help="Show main colors or all the colors"
          :items="options"
        />
        <SettingsSegmentedField
          v-model="bigMode"
          title="Big swatches"
          icon="i-hugeicons:grid-view"
          help="Shows each color as a larger tile with its hex value underneath."
          :items="bigOptions"
        />
      </div>
    </MobileSheet>

    <Teleport v-else to="body">
      <div
        v-show="open"
        ref="menuRef"
        class="theme-settings-menu WotakuMenu"
        :style="menuStyle"
      >
        <SettingsSegmentedField
          v-model="swatchMode"
          title="Swatches"
          icon="i-hugeicons:palette"
          help="Show main colors or all the colors"
          :items="options"
        />
        <SettingsSegmentedField
          v-model="bigMode"
          title="Big swatches"
          icon="i-hugeicons:grid-view"
          help="Shows each color as a larger tile with its hex value underneath."
          :items="bigOptions"
        />
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.theme-settings {
  position: relative;
  flex-shrink: 0;
}
.theme-settings-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--wotaku-c-text-1);
  opacity: 0.55;
  cursor: pointer;
  transition:
    opacity 0.25s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.theme-settings-btn:hover,
.theme-settings-btn[aria-expanded='true'] {
  color: var(--wotaku-c-text-1);
  opacity: 1;
  background: transparent;
}
.theme-settings-btn:active {
  transform: scale(0.94);
}
.theme-settings-btn span {
  font-size: 15px;
}
html.effects-disabled .theme-settings-btn {
  transition: none;
}
html.effects-disabled .theme-settings-btn:active {
  transform: none;
}
.theme-settings-menu {
  --wotaku-menu-background-color: var(--wk-c-menu-bg);
  --wotaku-menu-text-color: var(--wotaku-c-text-1);
  position: fixed;
  z-index: 100;
  width: 260px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 24px);
  overflow-y: auto;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--wotaku-c-divider);
  background-color: var(--wotaku-c-bg-elv);
  box-shadow: var(--wotaku-shadow-3, 0 4px 16px rgba(0, 0, 0, 0.3));
}
.theme-settings-menu > * + *,
.theme-settings-fields > * + * {
  margin-top: 14px;
}
.filter-sheet-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 2px solid var(--wotaku-c-divider);
  border-radius: 8px;
  background-color: var(--wotaku-c-bg-alt);
  color: var(--wotaku-c-text-2);
  cursor: pointer;
  transition:
    color 0.2s,
    border-color 0.2s,
    background-color 0.2s;
}
.filter-sheet-close:hover,
.filter-sheet-close:focus-visible {
  border-color: var(--wotaku-c-brand-1);
  background-color: var(--wotaku-c-brand-soft);
  color: var(--wotaku-c-brand-1);
  outline: none;
}
.filter-sheet-close > span {
  width: 16px;
  height: 16px;
}
</style>
