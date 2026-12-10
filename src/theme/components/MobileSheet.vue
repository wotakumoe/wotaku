<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { nextTick, onScopeDispose, ref, watch } from 'vue'

import { useEffects } from '../composables/use-effects'

const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    label?: string
    id?: string
  }>(),
  {
    title: '',
    label: '',
    id: undefined
  }
)

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const card = ref<HTMLElement>()
const expanded = ref(false)
const { effectsEnabled } = useEffects()

let previousFocus: HTMLElement | undefined
let previousOverflow = ''
let bodyLocked = false

function close() {
  emit('update:open', false)
}

function toggleExpanded() {
  expanded.value = !expanded.value
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return

  event.preventDefault()
  close()
}

watch(
  () => props.open,
  (open) => {
    if (typeof document === 'undefined') return

    expanded.value = false

    if (open) {
      previousFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : undefined
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      bodyLocked = true
      window.addEventListener('keydown', onKeydown)
      void nextTick(() => card.value?.focus({ preventScroll: true }))
      return
    }

    if (bodyLocked) {
      document.body.style.overflow = previousOverflow
      bodyLocked = false
    }
    window.removeEventListener('keydown', onKeydown)

    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })

    previousFocus = undefined
  }
)

onScopeDispose(() => {
  if (bodyLocked) document.body.style.overflow = previousOverflow
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition
      name="mobile-sheet"
      :css="effectsEnabled"
      :duration="effectsEnabled ? { enter: 320, leave: 320 } : 0"
    >
      <div v-if="open" class="mobile-sheet-root">
        <div class="mobile-sheet-backdrop" @click="close" />
        <div
          :id="id"
          ref="card"
          class="mobile-sheet-card"
          :class="{ 'is-expanded': expanded }"
          role="dialog"
          aria-modal="true"
          :aria-label="label || title || 'Details'"
          tabindex="-1"
        >
          <div class="mobile-sheet-head">
            <slot name="header">
              <h2 class="mobile-sheet-title">{{ title }}</h2>
            </slot>
            <button
              type="button"
              class="mobile-sheet-maximize"
              :aria-label="expanded ? 'Restore sheet' : 'Maximize sheet'"
              :aria-pressed="expanded"
              @click="toggleExpanded"
            >
              <span
                :class="expanded ? 'i-lucide-minimize' : 'i-lucide-maximize'"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              class="mobile-sheet-close"
              aria-label="Close"
              @click="close"
            >
              <span class="i-lucide:x" aria-hidden="true" />
            </button>
          </div>
          <div class="mobile-sheet-body">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mobile-sheet-root {
  position: fixed;
  inset: 0;
  z-index: 9998;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overscroll-behavior: none;
}

.mobile-sheet-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.mobile-sheet-card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 55dvh;
  padding-bottom: env(safe-area-inset-bottom);
  border: 1px solid var(--wotaku-c-divider);
  border-bottom: 0;
  border-radius: 20px 20px 0 0;
  background: var(--wotaku-c-bg-elv);
  box-shadow: var(--wotaku-shadow-3);
  outline: none;
  overflow: hidden;
  transition:
    max-height 0.3s cubic-bezier(0.16, 1, 0.3, 1),
    border-radius 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.mobile-sheet-card.is-expanded {
  height: 100dvh;
  max-height: 100dvh;
  border-radius: 0;
}

html.effects-disabled .mobile-sheet-card {
  transition: none;
}

@media (prefers-reduced-motion: reduce) {
  .mobile-sheet-card {
    transition: none;
  }
}

.mobile-sheet-head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 15px 10px;
}

.mobile-sheet-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  margin-inline-start: 18px;
  color: var(--wotaku-c-text-1);
  font-size: 1.0625rem;
  line-height: 1.4;
  font-weight: 600;
}

.mobile-sheet-maximize,
.mobile-sheet-close {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  color: var(--wotaku-c-text-2);
}

.mobile-sheet-close {
  margin-inline-start: -8px;
}

.mobile-sheet-maximize:hover,
.mobile-sheet-close:hover {
  background: var(--wotaku-c-default-soft);
}

.mobile-sheet-maximize span {
  width: 16px;
  height: 16px;
  min-width: 0;
}

/* The lucide x glyph is drawn smaller than maximize, so give it a slightly
   larger box to match its visual size. */
.mobile-sheet-close span {
  width: 22px;
  height: 22px;
  min-width: 0;
}

.mobile-sheet-body {
  flex: 1;
  min-height: 0;
  padding: 0 20px 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
  color: var(--wotaku-c-text-2);
}

.mobile-sheet-enter-active .mobile-sheet-backdrop,
.mobile-sheet-leave-active .mobile-sheet-backdrop {
  transition: opacity 0.2s ease;
}

.mobile-sheet-enter-active .mobile-sheet-card,
.mobile-sheet-leave-active .mobile-sheet-card {
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.mobile-sheet-enter-from .mobile-sheet-backdrop,
.mobile-sheet-leave-to .mobile-sheet-backdrop {
  opacity: 0;
}

.mobile-sheet-enter-from .mobile-sheet-card,
.mobile-sheet-leave-to .mobile-sheet-card {
  transform: translateY(100%);
}
</style>
