<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type * as DefaultTheme from '@/shared/types/default-theme'
import { useRoute } from '@/theme/shared/client'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useData } from '../../composables/base/data'
import { resolveTitle, useActiveAnchor } from '../../composables/base/outline'
import WotakuDocOutlineItem from '../doc/WotakuDocOutlineItem.vue'

type OutlineItem = DefaultTheme.OutlineItem

const props = defineProps<{
  headers: OutlineItem[]
}>()

const { theme } = useData()
const route = useRoute()

const flyoutEl = ref<HTMLElement | null>(null)
const scrollEl = ref<HTMLElement | null>(null)
const triggerEl = ref<HTMLButtonElement | null>(null)
const trackerMarker = ref<HTMLElement | null>(null)

useActiveAnchor(flyoutEl, trackerMarker)

const open = ref(false)
const pinned = ref(false)
const outlineLabel = computed(() => resolveTitle(theme.value))
const flyoutStyle = ref<Record<string, string>>({})
let closeTimer: ReturnType<typeof setTimeout> | null = null
let restoringFocus = false

const HOVER_CLOSE_DELAY = 180

function cancelClose() {
  if (closeTimer === null) return

  clearTimeout(closeTimer)
  closeTimer = null
}

function scheduleClose() {
  if (pinned.value) return

  cancelClose()
  closeTimer = setTimeout(() => {
    closeTimer = null
    closeFlyout()
  }, HOVER_CLOSE_DELAY)
}

function flyoutLeft(trigger: HTMLElement) {
  const sidebar = trigger.closest('.WotakuSidebar')
  return (
    (sidebar?.getBoundingClientRect().right ?? trigger.getBoundingClientRect().right) + 10
  )
}

function positionFlyout() {
  const trigger = triggerEl.value
  const panel = flyoutEl.value
  if (!trigger || !panel) return

  const triggerRect = trigger.getBoundingClientRect()
  const height = panel.offsetHeight
  const maxTop = Math.max(8, window.innerHeight - height - 8)
  const top = Math.min(Math.max(8, triggerRect.top), maxTop)

  flyoutStyle.value = {
    top: `${top}px`,
    left: `${flyoutLeft(trigger)}px`
  }
}

function scrollActiveIntoView() {
  const scroller = scrollEl.value
  const active = scroller?.querySelector<HTMLElement>('a.outline-link.active')
  if (!scroller || !active) return

  const scrollerRect = scroller.getBoundingClientRect()
  const activeRect = active.getBoundingClientRect()
  const margin = 12

  if (activeRect.top < scrollerRect.top + margin) {
    scroller.scrollTop += activeRect.top - scrollerRect.top - margin
  } else if (activeRect.bottom > scrollerRect.bottom - margin) {
    scroller.scrollTop += activeRect.bottom - scrollerRect.bottom + margin
  }
}

function focusFirstInPanel() {
  const panel = flyoutEl.value
  const target =
    panel?.querySelector<HTMLElement>('a.outline-link') ??
    panel?.querySelector<HTMLElement>('button:not([disabled])')

  target?.focus({ preventScroll: true })
}

function openFlyout(moveFocus = false, pin = false) {
  cancelClose()
  if (pin) pinned.value = true

  if (!open.value) {
    open.value = true
    positionFlyout()
    void nextTick(() => {
      positionFlyout()
      scrollActiveIntoView()
      if (moveFocus) focusFirstInPanel()
    })
    return
  }

  if (moveFocus) focusFirstInPanel()
}

function closeFlyout(restoreFocus = false) {
  cancelClose()
  pinned.value = false
  if (!open.value) return

  const trigger = triggerEl.value
  open.value = false

  if (restoreFocus) {
    void nextTick(() => {
      restoringFocus = true
      trigger?.focus({ preventScroll: true })
      restoringFocus = false
    })
  }
}

function onTriggerFocus(event: FocusEvent) {
  if (restoringFocus) return

  const trigger = event.currentTarget
  if (!(trigger instanceof HTMLElement) || !trigger.matches(':focus-visible')) return

  openFlyout(true)
}

function onTriggerClick() {
  if (pinned.value) {
    closeFlyout()
    return
  }

  openFlyout(false, true)
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    onTriggerClick()
    return
  }

  if (event.key !== 'ArrowDown' && event.key !== 'ArrowRight') return

  event.preventDefault()
  openFlyout(true, true)
}

function onPanelClick(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Element)) return
  if (!target.closest('a.outline-link')) return

  closeFlyout()
}

function onPointerDown(event: Event) {
  if (!open.value) return

  const target = event.target
  if (!(target instanceof Node)) return
  if (triggerEl.value?.contains(target) || flyoutEl.value?.contains(target)) {
    cancelClose()
    return
  }

  closeFlyout()
}

function onFocusIn(event: FocusEvent) {
  if (!open.value || pinned.value) return

  const target = event.target
  if (!(target instanceof Node)) return
  if (triggerEl.value?.contains(target) || flyoutEl.value?.contains(target)) {
    cancelClose()
    return
  }

  closeFlyout()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !open.value) return

  event.preventDefault()
  const active = document.activeElement
  const focusInside =
    active instanceof Node &&
    !!(triggerEl.value?.contains(active) || flyoutEl.value?.contains(active))

  closeFlyout(focusInside)
}

function onResize() {
  if (!window.matchMedia('(min-width: 768px)').matches) {
    closeFlyout()
    return
  }

  if (open.value) positionFlyout()
}

function onScroll(event: Event) {
  if (!open.value || pinned.value) return

  const target = event.target
  if (target instanceof Node && flyoutEl.value?.contains(target)) return

  closeFlyout()
}

watch(
  () => route.path,
  () => {
    closeFlyout()
  }
)

watch(
  () => props.headers,
  () => {
    closeFlyout()
  }
)

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('focusin', onFocusIn)
  window.addEventListener('resize', onResize)
  window.addEventListener('scroll', onScroll, true)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('focusin', onFocusIn)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', onScroll, true)
  cancelClose()
})
</script>

<template>
  <button
    ref="triggerEl"
    type="button"
    class="compact-bar-outline-trigger"
    :class="{ 'is-open': open }"
    :aria-label="outlineLabel"
    aria-haspopup="true"
    :aria-expanded="open"
    aria-controls="compact-bar-outline-flyout"
    @pointerenter="openFlyout()"
    @pointerleave="scheduleClose"
    @focus="onTriggerFocus"
    @blur="scheduleClose"
    @click="onTriggerClick"
    @keydown="onTriggerKeydown"
  >
    <span
      class="i-hugeicons:text-align-left compact-bar-outline-trigger-icon"
      aria-hidden="true"
    />
  </button>

  <Teleport to="body">
    <nav
      id="compact-bar-outline-flyout"
      ref="flyoutEl"
      class="compact-bar-outline-flyout"
      :class="{ 'is-open': open }"
      :style="flyoutStyle"
      :aria-label="outlineLabel"
      :aria-hidden="!open"
      :inert="!open"
      @pointerenter="cancelClose"
      @pointerleave="scheduleClose"
      @focusin="cancelClose"
      @click="onPanelClick"
    >
      <div ref="scrollEl" class="compact-bar-outline-scroll">
        <div class="compact-bar-outline-list">
          <WotakuDocOutlineItem :headers="headers" root />
        </div>
        <span
          ref="trackerMarker"
          class="compact-bar-outline-tracker"
          aria-hidden="true"
        />
      </div>
    </nav>
  </Teleport>
</template>

<style scoped>
.compact-bar-outline-trigger {
  position: relative;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background-color: transparent;
  color: var(--wotaku-c-text-2);
  cursor: pointer;
  transition:
    background-color 0.2s,
    color 0.2s,
    transform 0.15s;
  -webkit-tap-highlight-color: transparent;
}

.compact-bar-outline-trigger:hover {
  background-color: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-text-1);
}

.compact-bar-outline-trigger:active {
  transform: scale(0.95);
}

.compact-bar-outline-trigger.is-open,
.compact-bar-outline-trigger.is-open:hover {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-brand-1);
}

.compact-bar-outline-trigger.is-open::before {
  position: absolute;
  top: 50%;
  left: -11px;
  width: 3px;
  height: 24px;
  border-radius: 0 3px 3px 0;
  background-color: var(--wotaku-c-brand-1);
  content: '';
  transform: translateY(-50%);
}

.compact-bar-outline-trigger:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
}

.compact-bar-outline-trigger-icon {
  display: block;
  width: 24px;
  height: 24px;
  opacity: 0.9;
}

.compact-bar-outline-trigger.is-open .compact-bar-outline-trigger-icon {
  opacity: 1;
}

.compact-bar-outline-flyout {
  position: fixed;
  z-index: 250;
  display: flex;
  flex-direction: column;
  width: 232px;
  max-width: calc(100vw - 96px);
  max-height: calc(100vh - 16px);
  padding: 8px;
  border: 2px solid #3d3d3d;
  border-radius: 12px;
  background-color: var(--wotaku-c-bg-elv);
  color: var(--wotaku-c-text-1);
  box-shadow: var(--wotaku-shadow-3);
  overflow: hidden;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateX(-6px);
  box-sizing: border-box;
  transition:
    opacity 0.15s ease,
    transform 0.15s ease,
    visibility 0s linear 0.15s;
}

.compact-bar-outline-flyout.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translateX(0);
  transition:
    opacity 0.15s ease,
    transform 0.15s ease,
    visibility 0s;
}

.compact-bar-outline-scroll {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
}

.compact-bar-outline-tracker {
  display: none;
}

.compact-bar-outline-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  width: 100%;
}

.compact-bar-outline-scroll .compact-bar-outline-list :deep(.WotakuDocOutlineItem) {
  padding: 0;
  margin: 0;
  list-style: none;
}

.compact-bar-outline-scroll .compact-bar-outline-list :deep(.WotakuDocOutlineItem.root) {
  z-index: auto;
}

.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.WotakuDocOutlineItem.root > li) {
  position: relative;
}

.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.WotakuDocOutlineItem.nested) {
  padding: 1px 0 0;
  margin: 0;
}

.compact-bar-outline-scroll .compact-bar-outline-list :deep(.outline-link) {
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 6px 10px;
  border-radius: 8px;
  color: var(--wotaku-c-text-2);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
  text-decoration: none;
  box-sizing: border-box;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.WotakuDocOutlineItem.root > li > .outline-link) {
  padding: 6px 36px 6px 10px;
}

.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.WotakuDocOutlineItem.nested .outline-link) {
  min-height: 32px;
  padding: 6px 10px 6px 22px;
  font-size: 13px;
}

.compact-bar-outline-scroll .compact-bar-outline-list :deep(.outline-link:hover),
.compact-bar-outline-scroll .compact-bar-outline-list :deep(.outline-link:focus),
.compact-bar-outline-scroll .compact-bar-outline-list :deep(.outline-link.active) {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-brand-1);
  font-weight: 500;
}

.compact-bar-outline-scroll .compact-bar-outline-list :deep(.outline-link:focus-visible) {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: -2px;
}

.compact-bar-outline-scroll .compact-bar-outline-list :deep(.toc-bookmark-btn) {
  position: absolute;
  inset-block-start: 2px;
  inset-inline-end: 2px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background-color: transparent;
  color: var(--wotaku-c-text-2);
  cursor: pointer;
  opacity: 0;
  transition:
    opacity 0.2s,
    background-color 0.15s,
    color 0.15s;
}

.compact-bar-outline-scroll .compact-bar-outline-list :deep(.toc-bookmark-btn:hover) {
  background-color: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-brand-1);
}

.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.WotakuDocOutlineItem.root > li:hover .toc-bookmark-btn),
.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.WotakuDocOutlineItem.root > li:focus-within .toc-bookmark-btn),
.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.WotakuDocOutlineItem.root > li .toc-bookmark-btn.is-bookmarked) {
  opacity: 1;
}

.compact-bar-outline-scroll
  .compact-bar-outline-list
  :deep(.toc-bookmark-btn:focus-visible) {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
}

html.effects-disabled .compact-bar-outline-trigger,
html.effects-disabled .compact-bar-outline-flyout,
html.effects-disabled .compact-bar-outline-flyout.is-open {
  transition: none !important;
}
</style>
