<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useResizeObserver, useWindowSize } from '@vueuse/core'
import {
  DrawerContent,
  DrawerHandle,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle
} from 'reka-ui'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useEffects } from '../composables/use-effects'

const { effectsEnabled } = useEffects()

const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    label?: string
    id?: string
    flush?: boolean
    bodyClass?: string
    returnFocus?: HTMLElement | null
    snapPoints?: number[]
    initialSnapPoint?: number
    /** Raise overlay and card above other open sheets. */
    stackLevel?: number
    /**
     * Rest at the content's natural height (capped at `initialSnapPoint` of the
     * viewport) instead of a fixed fraction. Swiping up still expands to full.
     */
    fitContent?: boolean
  }>(),
  {
    title: '',
    label: '',
    id: undefined,
    flush: false,
    bodyClass: undefined,
    returnFocus: null,
    snapPoints: () => [0.55, 1],
    initialSnapPoint: 0.55,
    stackLevel: 0,
    fitContent: false
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  'open-auto-focus': [event: Event]
  'escape-key-down': [event: KeyboardEvent]
}>()

const activeSnapPoint = ref<number | string | null>(props.initialSnapPoint)
const previousFocus = ref<HTMLElement | null>(null)
const finalFocus = computed(() => props.returnFocus ?? previousFocus.value ?? false)
const overlayZIndex = 9998 + (props.stackLevel || 0) * 2
const contentZIndex = overlayZIndex + 1
// Continue the exit animation from the dragged position instead of snapping back.
const swipeExitOffset = ref(0)
// Play the entrance only on open so toggling Effects doesn't replay it.
const opening = ref(props.open && effectsEnabled.value)
let openingTimer: ReturnType<typeof setTimeout> | undefined

function stopOpening() {
  opening.value = false
  if (openingTimer !== undefined) {
    clearTimeout(openingTimer)
    openingTimer = undefined
  }
}

function startOpening() {
  stopOpening()
  if (!effectsEnabled.value || typeof window === 'undefined') return

  opening.value = true
  openingTimer = setTimeout(stopOpening, 500)
}

if (opening.value && typeof window !== 'undefined') {
  openingTimer = setTimeout(stopOpening, 500)
}

onBeforeUnmount(stopOpening)

watch(effectsEnabled, (enabled) => {
  if (!enabled) stopOpening()
})

const bodyRef = ref<HTMLElement>()
const contentRef = ref<HTMLElement>()
const fitContentHeight = ref<number | null>(null)
const { height: viewportHeight } = useWindowSize()

/**
 * Natural height of the sheet contents (handle + head + body + bottom
 * padding), capped at the resting ratio of the viewport. Falls back to the
 * plain ratio until the content has been measured.
 */
const restingSnapPoint = computed<number>(() => {
  if (!props.fitContent) return props.initialSnapPoint

  const vh =
    viewportHeight.value || (typeof window !== 'undefined' ? window.innerHeight : 0)
  if (!fitContentHeight.value || vh <= 0) return props.initialSnapPoint

  return Math.min(fitContentHeight.value, vh * props.initialSnapPoint)
})

const resolvedSnapPoints = computed<number[]>(() =>
  props.fitContent ? [restingSnapPoint.value, 1] : props.snapPoints
)

function measureFitContent() {
  if (!props.fitContent) return

  const body = bodyRef.value
  const content = contentRef.value
  if (!body || !content) return

  const bodyRect = body.getBoundingClientRect()
  const contentRect = content.getBoundingClientRect()
  if (bodyRect.height <= 0 || contentRect.height <= 0) return

  const card =
    body.offsetParent instanceof HTMLElement ? body.offsetParent : body.parentElement
  const bodyStyle = window.getComputedStyle(body)
  const cardStyle = card ? window.getComputedStyle(card) : null
  const bodyPadBottom = Number.parseFloat(bodyStyle.paddingBottom) || 0
  // The card's bottom padding is the safe-area inset plus the current snap
  // offset (and swipe travel) so content stays pinned to the viewport bottom.
  // Only the safe-area part belongs in the natural height.
  const snapOffset = Math.max(
    0,
    Number.parseFloat(cardStyle?.getPropertyValue('--drawer-snap-point-offset') ?? '') ||
      0
  )
  const swipeTravel = Math.max(
    0,
    Number.parseFloat(cardStyle?.getPropertyValue('--drawer-swipe-movement-y') ?? '') || 0
  )
  const cardPadBottom = Math.max(
    0,
    (Number.parseFloat(cardStyle?.paddingBottom ?? '') || 0) - snapOffset - swipeTravel
  )

  // Body offset from the card's top edge, plus the content height inside the
  // scroll area and the bottom paddings the body and safe area add below it.
  const contentBottom = contentRect.bottom - bodyRect.top + body.scrollTop
  const height = body.offsetTop + contentBottom + bodyPadBottom + cardPadBottom
  if (height > 0) fitContentHeight.value = Math.ceil(height)
}

useResizeObserver(contentRef, measureFitContent)

// Keep the resting snap in sync with the measured content, unless the sheet is
// currently expanded to full height.
watch(restingSnapPoint, (point) => {
  if (!props.fitContent || !props.open) return
  if (activeSnapPoint.value !== 1) activeSnapPoint.value = point
})

watch(
  () => props.open,
  async (open) => {
    if (!open) {
      stopOpening()
      return
    }
    if (typeof document === 'undefined') return

    startOpening()
    swipeExitOffset.value = 0
    // Reset to the resting snap so a previously expanded sheet doesn't reopen full height.
    activeSnapPoint.value = restingSnapPoint.value
    previousFocus.value =
      document.activeElement instanceof HTMLElement ? document.activeElement : null

    if (props.fitContent) {
      await nextTick()
      measureFitContent()
    }
  }
)

function onOpenChange(open: boolean, details?: { reason?: string }) {
  if (!open) {
    const card = bodyRef.value?.closest<HTMLElement>('.mobile-sheet-card')
    const movement =
      details?.reason === 'swipe'
        ? Number.parseFloat(
            card?.style.getPropertyValue('--drawer-swipe-movement-y') ?? ''
          )
        : 0

    swipeExitOffset.value = Number.isFinite(movement) && movement > 0 ? movement : 0
  }

  emit('update:open', open)
}

function onCloseAutoFocus(event: Event) {
  const target = finalFocus.value
  if (!target) return

  event.preventDefault()
  if (!target.isConnected) return
  target.focus({ preventScroll: true })

  // Pointer-driven closes can move focus to the page after reka's restore.
  window.setTimeout(() => {
    if (target.isConnected && document.activeElement === document.body) {
      target.focus({ preventScroll: true })
    }
  }, 0)
}
</script>

<template>
  <DrawerRoot
    :open="open"
    v-model:snap-point="activeSnapPoint"
    :snap-points="resolvedSnapPoints"
    swipe-direction="down"
    @update:open="onOpenChange"
  >
    <DrawerPortal>
      <DrawerOverlay
        class="mobile-sheet-backdrop"
        :style="{ zIndex: overlayZIndex }"
        :class="{
          'mobile-sheet-no-effects': !effectsEnabled,
          'mobile-sheet-opening': opening
        }"
      />
      <!-- No DrawerDescription, so drop reka's aria-describedby instead of
           leaving it pointing at a missing element. -->
      <DrawerContent
        v-bind="id ? { id } : {}"
        class="mobile-sheet-card"
        :class="{
          'mobile-sheet-no-effects': !effectsEnabled,
          'mobile-sheet-opening': opening
        }"
        :style="{
          '--wk-sheet-exit-offset': `${swipeExitOffset}px`,
          zIndex: contentZIndex
        }"
        :aria-describedby="undefined"
        :aria-label="label || undefined"
        :final-focus="finalFocus"
        @open-auto-focus="emit('open-auto-focus', $event)"
        @escape-key-down="emit('escape-key-down', $event)"
        @close-auto-focus="onCloseAutoFocus"
      >
        <DrawerHandle class="mobile-sheet-handle" />
        <div class="mobile-sheet-head">
          <DrawerTitle class="mobile-sheet-title">{{ title }}</DrawerTitle>
          <slot name="title-extra" />
        </div>
        <div
          ref="bodyRef"
          class="mobile-sheet-body"
          :class="[bodyClass, { 'mobile-sheet-body--flush': flush }]"
        >
          <div v-if="fitContent" ref="contentRef" class="mobile-sheet-content">
            <slot />
          </div>
          <slot v-else />
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>

<style scoped>
.mobile-sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9998;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.mobile-sheet-backdrop.mobile-sheet-opening {
  animation: mobile-sheet-backdrop-in 0.2s ease;
}

.mobile-sheet-backdrop[data-state='closed'] {
  animation: mobile-sheet-backdrop-out 0.2s ease;
}

.mobile-sheet-card {
  --wk-sheet-max-height: 95dvh;
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: var(--wk-sheet-max-height);
  max-height: var(--wk-sheet-max-height);
  padding-bottom: calc(
    env(safe-area-inset-bottom) +
      max(
        0px,
        calc(var(--drawer-snap-point-offset, 0px) + var(--drawer-swipe-movement-y, 0px))
      )
  );
  border: 1px solid var(--wotaku-c-divider);
  border-bottom: 0;
  border-radius: 20px 20px 0 0;
  background: var(--wotaku-sidebar-bg-color);
  box-shadow: var(--wotaku-shadow-3);
  outline: none;
  overflow: hidden;
  transform: translateY(
    max(
      0px,
      calc(var(--drawer-snap-point-offset, 0px) + var(--drawer-swipe-movement-y, 0px))
    )
  );
  transition:
    transform 450ms cubic-bezier(0.32, 0.72, 0, 1),
    padding-bottom 450ms cubic-bezier(0.32, 0.72, 0, 1);
  will-change: transform, translate;
}

@media (min-width: 768px) and (max-width: 959px) {
  .mobile-sheet-card {
    width: 50vw;
    margin-inline: auto;
  }
}

.mobile-sheet-card.mobile-sheet-opening {
  animation: mobile-sheet-in 450ms cubic-bezier(0.32, 0.72, 0, 1);
}

.mobile-sheet-card[data-state='closed'] {
  animation: mobile-sheet-out 450ms cubic-bezier(0.32, 0.72, 0, 1);
}

.mobile-sheet-card[data-swiping] {
  transition-duration: 0ms;
  user-select: none;
}

.mobile-sheet-handle {
  flex: none;
  width: 48px;
  height: 6px;
  margin: 12px auto 0;
  border-radius: 9999px;
  background-color: var(--wotaku-c-divider);
}

.mobile-sheet-head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 20px 10px;
}

.mobile-sheet-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--wotaku-c-text-1);
  font-size: 1.0625rem;
  line-height: 1.4;
  font-weight: 600;
}

.mobile-sheet-body {
  flex: 1;
  min-height: 0;
  padding: 0 20px 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
  color: var(--wotaku-c-text-2);
}

.mobile-sheet-body--flush {
  padding: 0;
}

@keyframes mobile-sheet-backdrop-in {
  from {
    opacity: 0;
  }
}

@keyframes mobile-sheet-backdrop-out {
  to {
    opacity: 0;
  }
}

@keyframes mobile-sheet-in {
  from {
    translate: 0 100dvh;
  }
}

@keyframes mobile-sheet-out {
  from {
    translate: 0 var(--wk-sheet-exit-offset, 0px);
  }
  to {
    translate: 0 100dvh;
  }
}

/* Effects are also gated per instance so the sheet never animates even if the
   global `effects-disabled` class is missing (e.g. a stale page/shell). */
.mobile-sheet-no-effects,
html.effects-disabled .mobile-sheet-card,
html.effects-disabled .mobile-sheet-backdrop {
  animation: none !important;
  transition: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

@media (prefers-reduced-motion: reduce) {
  .mobile-sheet-card,
  .mobile-sheet-backdrop {
    animation: none;
    transition: none;
  }
}
</style>
