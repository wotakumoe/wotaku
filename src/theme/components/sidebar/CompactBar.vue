<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type * as DefaultTheme from '@/shared/types/default-theme'
import { useData, useRoute } from '@/theme/shared/client'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { isActive } from '../../../shared/client'
import { useLayout } from '../../composables/base/layout'
import { useCompactBar } from '../../composables/use-compact-bar'
import { useSidebarFlyoutState } from '../../composables/use-sidebar-flyout'
import { hasActiveLink } from '../../shared/base/sidebar'
import WotakuLink from '../link/WotakuLink.vue'
import CompactBarOutline from './CompactBarOutline.vue'

type SidebarItem = DefaultTheme.SidebarItem

const props = defineProps<{
  items: SidebarItem[]
}>()

const { page } = useData()
const route = useRoute()
const { headers, hasAside, leftAside } = useLayout()
const { compactBarEnabled, compactBarFloatEnabled } = useCompactBar()
const sidebarFlyout = useSidebarFlyoutState()
const showOutlineTrigger = computed(
  () =>
    compactBarEnabled.value &&
    hasAside.value &&
    !leftAside.value &&
    headers.value.length > 0
)

const railRoot = ref<HTMLElement | null>(null)
const activeItems = shallowRef<SidebarItem[]>([])
const panelStyles = ref<Record<number, Record<string, string>>>({})
// Flyout DOM refs and triggers (level 0 = rail, level N+1 = panel N).
const panelEls: Record<number, HTMLElement> = {}
const submenuTriggers = new Map<number, HTMLElement>()
let railTriggerEl: HTMLElement | null = null
const tooltip = ref<{ text: string; top: number; left: number } | null>(null)
let closeTimer: ReturnType<typeof setTimeout> | null = null
let listening = false

const HOVER_CLOSE_DELAY = 140

function itemLabel(text?: string) {
  return (text ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function itemIconHtml(text?: string) {
  return (text ?? '').match(/^\s*(<span\b[^>]*>.*?<\/span>)/)?.[1] ?? ''
}

function hasChildren(item: SidebarItem) {
  return !!item.items?.length
}

function isItemActive(item: SidebarItem) {
  const path = page.value.relativePath

  if (item.link && isActive(path, item.link)) return true

  return item.items ? hasActiveLink(path, item.items) : false
}

function isLinkActive(link?: string) {
  return !!link && isActive(page.value.relativePath, link)
}

function setPanelEl(level: number, el: unknown) {
  if (el instanceof HTMLElement) panelEls[level] = el
  else delete panelEls[level]
}

function isInsideActive(target: EventTarget | null) {
  if (!(target instanceof Node)) return false
  if (railRoot.value?.contains(target)) return true

  return activeItems.value.some((_, level) => panelEls[level]?.contains(target))
}

function showTooltip(event: Event, item: SidebarItem) {
  if (activeItems.value.length) return

  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return

  const rect = target.getBoundingClientRect()
  tooltip.value = {
    text: itemLabel(item.text),
    top: rect.top + rect.height / 2,
    left: compactBarFloatEnabled.value ? flyoutLeft(target) : rect.right + 10
  }
}

function hideTooltip() {
  tooltip.value = null
}

function flyoutLeft(trigger: HTMLElement) {
  const sidebar = trigger.closest('.WotakuSidebar')
  return (
    (sidebar?.getBoundingClientRect().right ?? trigger.getBoundingClientRect().right) + 10
  )
}

function positionPanels() {
  if (!activeItems.value.length) return

  const styles: Record<number, Record<string, string>> = {}
  let previousRight = 0

  for (let level = 0; level < activeItems.value.length; level++) {
    const panel = panelEls[level]
    const trigger = level === 0 ? railTriggerEl : submenuTriggers.get(level - 1)
    if (!panel || !trigger) continue

    const triggerRect = trigger.getBoundingClientRect()
    const width = panel.offsetWidth || 232
    const height = panel.offsetHeight
    const maxTop = Math.max(8, window.innerHeight - height - 8)
    const top = Math.min(Math.max(8, triggerRect.top), maxTop)

    let left: number
    if (level === 0) {
      left = flyoutLeft(trigger)
    } else {
      const maxLeft = Math.max(8, window.innerWidth - width - 8)
      left = Math.min(previousRight + 6, maxLeft)
    }

    styles[level] = { top: `${top}px`, left: `${left}px` }
    previousRight = left + width
  }

  panelStyles.value = styles
}

function cancelClose() {
  if (closeTimer === null) return

  clearTimeout(closeTimer)
  closeTimer = null
}

function scheduleClose() {
  cancelClose()
  closeTimer = setTimeout(() => {
    closeTimer = null
    closeFlyout()
  }, HOVER_CLOSE_DELAY)
}

function prunePanels(keep: number) {
  if (activeItems.value.length <= keep) return

  activeItems.value = activeItems.value.slice(0, keep)

  for (const key of submenuTriggers.keys()) {
    if (key >= keep - 1) submenuTriggers.delete(key)
  }

  const styles = { ...panelStyles.value }
  for (const key of Object.keys(styles)) {
    if (Number(key) >= keep) delete styles[Number(key)]
  }
  panelStyles.value = styles

  for (const key of Object.keys(panelEls)) {
    if (Number(key) >= keep) delete panelEls[Number(key)]
  }
}

function closeDeeper(level: number) {
  prunePanels(level + 1)
}

function closeFlyout(restoreFocus = false) {
  cancelClose()
  const trigger = railTriggerEl
  railTriggerEl = null
  activeItems.value = []
  submenuTriggers.clear()
  panelStyles.value = {}
  for (const key of Object.keys(panelEls)) delete panelEls[Number(key)]

  if (restoreFocus) {
    void nextTick(() => trigger?.focus({ preventScroll: true }))
  }
}

function openFlyout(item: SidebarItem, trigger: HTMLElement) {
  cancelClose()
  hideTooltip()

  if (activeItems.value[0] === item) {
    railTriggerEl = trigger
    return
  }

  submenuTriggers.clear()
  panelStyles.value = {}
  railTriggerEl = trigger
  activeItems.value = [item]

  void nextTick(() => {
    if (activeItems.value[0] !== item) return
    positionPanels()
  })
}

function openSubmenu(item: SidebarItem, event: Event, level: number) {
  const trigger = event.currentTarget
  if (!(trigger instanceof HTMLElement)) return

  cancelClose()

  if (activeItems.value[level + 1] === item) {
    submenuTriggers.set(level, trigger)
    return
  }

  prunePanels(level + 1)
  submenuTriggers.set(level, trigger)
  activeItems.value = [...activeItems.value, item]

  void nextTick(() => {
    if (activeItems.value[level + 1] !== item) return
    positionPanels()
  })
}

function onLinkEnter(event: Event, item: SidebarItem) {
  cancelClose()

  if (activeItems.value.length) closeFlyout()

  showTooltip(event, item)
}

function onFolderEnter(item: SidebarItem, event: Event) {
  const trigger = event.currentTarget
  if (!(trigger instanceof HTMLElement)) return

  openFlyout(item, trigger)
}

function onFolderFocus(item: SidebarItem, event: Event) {
  const trigger = event.currentTarget
  if (!(trigger instanceof HTMLElement)) return

  openFlyout(item, trigger)
}

function onFolderButtonClick(item: SidebarItem, event: MouseEvent) {
  const trigger = event.currentTarget
  if (!(trigger instanceof HTMLElement)) return

  if (activeItems.value[0] === item) {
    closeFlyout()
    return
  }

  openFlyout(item, trigger)
}

function focusFirstIn(container: HTMLElement | null | undefined) {
  container
    ?.querySelector<HTMLElement>('a[href], button:not([disabled])')
    ?.focus({ preventScroll: true })
}

function onFolderKeydown(item: SidebarItem, event: KeyboardEvent) {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowDown') return

  const trigger = event.currentTarget
  if (!(trigger instanceof HTMLElement)) return

  event.preventDefault()
  openFlyout(item, trigger)
  void nextTick(() => focusFirstIn(panelEls[0]))
}

function onSubmenuKeydown(item: SidebarItem, event: KeyboardEvent, level: number) {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowDown') return

  event.preventDefault()
  openSubmenu(item, event, level)
  void nextTick(() => focusFirstIn(panelEls[level + 1]))
}

function onPointerDown(event: Event) {
  if (!activeItems.value.length) return

  if (isInsideActive(event.target)) {
    cancelClose()
    return
  }

  closeFlyout()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !activeItems.value.length) return

  event.preventDefault()
  closeFlyout(true)
}

function onFocusIn(event: FocusEvent) {
  if (!activeItems.value.length) return

  if (isInsideActive(event.target)) {
    cancelClose()
    return
  }

  closeFlyout()
}

function onResize() {
  hideTooltip()

  if (!window.matchMedia('(min-width: 960px)').matches) {
    closeFlyout()
    return
  }

  if (activeItems.value.length) positionPanels()
}

function onScroll(event: Event) {
  hideTooltip()
  if (!activeItems.value.length) return

  const target = event.target
  if (!(target instanceof Node)) return
  if (railRoot.value?.contains(target)) return

  for (let level = 0; level < activeItems.value.length; level++) {
    if (panelEls[level]?.contains(target)) {
      closeDeeper(level)
      return
    }
  }

  closeFlyout()
}

function attachListeners() {
  if (listening) return

  listening = true
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('focusin', onFocusIn)
  window.addEventListener('resize', onResize)
  window.addEventListener('scroll', onScroll, true)
}

function detachListeners() {
  if (!listening) return

  listening = false
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('focusin', onFocusIn)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', onScroll, true)
}

watch(
  compactBarEnabled,
  (enabled) => {
    if (enabled) {
      attachListeners()
    } else {
      hideTooltip()
      closeFlyout()
      detachListeners()
    }
  },
  { immediate: true }
)

watch(
  () => route.path,
  () => {
    hideTooltip()
    closeFlyout()
  }
)

watch(
  () => props.items,
  () => {
    hideTooltip()
    closeFlyout()
  }
)

watch(
  () => activeItems.value.length > 0,
  (open) => {
    sidebarFlyout?.setOpen('compact-bar', open)
  },
  { immediate: true }
)

onMounted(() => {
  if (compactBarEnabled.value) attachListeners()
})

onUnmounted(() => {
  sidebarFlyout?.setOpen('compact-bar', false)
  detachListeners()
  cancelClose()
})
</script>

<template>
  <nav ref="railRoot" class="CompactBar" aria-label="Sidebar Navigation">
    <div class="compact-bar-scroll">
      <template v-for="(item, index) in items" :key="`${index}-${item.text}`">
        <WotakuLink
          v-if="item.link && !hasChildren(item)"
          class="compact-bar-item"
          :class="{ 'is-active': isItemActive(item) }"
          :href="item.link"
          :rel="item.rel"
          :target="item.target"
          :aria-current="isLinkActive(item.link) ? 'page' : undefined"
          @click="closeFlyout()"
          @mouseenter="onLinkEnter($event, item)"
          @mouseleave="hideTooltip"
          @focus="showTooltip($event, item)"
          @blur="hideTooltip"
        >
          <span
            class="compact-bar-icon"
            v-html="itemIconHtml(item.text)"
            aria-hidden="true"
          />
          <span class="visually-hidden">{{ itemLabel(item.text) }}</span>
        </WotakuLink>
        <WotakuLink
          v-else-if="item.link"
          class="compact-bar-item"
          :class="{
            'is-active': isItemActive(item),
            'is-open': activeItems[0] === item
          }"
          :href="item.link"
          :rel="item.rel"
          :target="item.target"
          :aria-current="isLinkActive(item.link) ? 'page' : undefined"
          aria-haspopup="true"
          :aria-expanded="activeItems[0] === item"
          :aria-controls="activeItems[0] === item ? 'compact-bar-flyout-0' : undefined"
          @click="closeFlyout()"
          @mouseenter="onFolderEnter(item, $event)"
          @mouseleave="scheduleClose"
          @focus="onFolderFocus(item, $event)"
          @blur="scheduleClose"
          @keydown="onFolderKeydown(item, $event)"
        >
          <span
            class="compact-bar-icon"
            v-html="itemIconHtml(item.text)"
            aria-hidden="true"
          />
          <span class="visually-hidden">{{ itemLabel(item.text) }}</span>
        </WotakuLink>
        <button
          v-else-if="hasChildren(item)"
          type="button"
          class="compact-bar-item"
          :class="{
            'is-active': isItemActive(item),
            'is-open': activeItems[0] === item
          }"
          aria-haspopup="true"
          :aria-expanded="activeItems[0] === item"
          :aria-controls="activeItems[0] === item ? 'compact-bar-flyout-0' : undefined"
          @click="onFolderButtonClick(item, $event)"
          @mouseenter="onFolderEnter(item, $event)"
          @mouseleave="scheduleClose"
          @focus="onFolderFocus(item, $event)"
          @blur="scheduleClose"
          @keydown="onFolderKeydown(item, $event)"
        >
          <span
            class="compact-bar-icon"
            v-html="itemIconHtml(item.text)"
            aria-hidden="true"
          />
          <span class="visually-hidden">{{ itemLabel(item.text) }}</span>
        </button>
      </template>
    </div>

    <div v-if="showOutlineTrigger" class="compact-bar-footer">
      <CompactBarOutline :headers="headers" />
    </div>
  </nav>

  <Teleport to="body">
    <Transition name="compact-bar-tooltip">
      <div
        v-if="tooltip"
        class="compact-bar-tooltip"
        :style="{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }"
        aria-hidden="true"
      >
        {{ tooltip.text }}
      </div>
    </Transition>
  </Teleport>

  <Teleport to="body">
    <nav
      v-for="(active, level) in activeItems"
      :key="`${level}-${active.text}`"
      :id="`compact-bar-flyout-${level}`"
      :ref="(el) => setPanelEl(level, el)"
      class="compact-bar-flyout"
      :style="panelStyles[level]"
      :aria-label="itemLabel(active.text)"
      @mouseenter="cancelClose"
      @mouseleave="scheduleClose"
    >
      <div class="flyout-list">
        <template v-for="(item, index) in active.items" :key="`${index}-${item.text}`">
          <WotakuLink
            v-if="item.link && !hasChildren(item)"
            class="flyout-link"
            :class="{ 'is-active': isLinkActive(item.link) }"
            :href="item.link"
            :target="item.target"
            :rel="item.rel"
            :aria-current="isLinkActive(item.link) ? 'page' : undefined"
            @mouseenter="closeDeeper(level)"
            @focus="closeDeeper(level)"
            @click="closeFlyout()"
          >
            {{ itemLabel(item.text) }}
          </WotakuLink>
          <WotakuLink
            v-else-if="item.link && hasChildren(item)"
            class="flyout-link flyout-link--parent"
            :class="{ 'is-active': isItemActive(item) }"
            :href="item.link"
            :rel="item.rel"
            :target="item.target"
            aria-haspopup="true"
            :aria-expanded="activeItems[level + 1] === item"
            :aria-controls="
              activeItems[level + 1] === item
                ? `compact-bar-flyout-${level + 1}`
                : undefined
            "
            @mouseenter="openSubmenu(item, $event, level)"
            @focus="openSubmenu(item, $event, level)"
            @click="closeFlyout()"
            @keydown="onSubmenuKeydown(item, $event, level)"
          >
            <span class="flyout-link-label">{{ itemLabel(item.text) }}</span>
            <span
              class="wotaku-icon-chevron-right flyout-link-arrow"
              aria-hidden="true"
            />
          </WotakuLink>
          <button
            v-else-if="hasChildren(item)"
            type="button"
            class="flyout-link flyout-link--parent"
            :class="{ 'is-active': isItemActive(item) }"
            aria-haspopup="true"
            :aria-expanded="activeItems[level + 1] === item"
            :aria-controls="
              activeItems[level + 1] === item
                ? `compact-bar-flyout-${level + 1}`
                : undefined
            "
            @mouseenter="openSubmenu(item, $event, level)"
            @focus="openSubmenu(item, $event, level)"
            @click="openSubmenu(item, $event, level)"
            @keydown="onSubmenuKeydown(item, $event, level)"
          >
            <span class="flyout-link-label">{{ itemLabel(item.text) }}</span>
            <span
              class="wotaku-icon-chevron-right flyout-link-arrow"
              aria-hidden="true"
            />
          </button>
          <div v-else class="flyout-link flyout-link--disabled">
            {{ itemLabel(item.text) }}
          </div>
        </template>
      </div>
    </nav>
  </Teleport>
</template>

<style scoped>
.CompactBar {
  display: none;
  flex-direction: column;
  align-items: center;
  width: 100%;
  padding: 8px 0 16px;
  box-sizing: border-box;
}

.compact-bar-scroll {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.compact-bar-scroll::-webkit-scrollbar {
  display: none;
}

.compact-bar-footer {
  display: flex;
  flex-shrink: 0;
  justify-content: center;
  width: 100%;
  padding-top: 8px;
}

@media (min-width: 960px) {
  html.compact-bar .CompactBar {
    display: flex;
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
  }
}

.compact-bar-item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background-color: transparent;
  color: var(--wotaku-c-text-2);
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color 0.2s,
    color 0.2s,
    transform 0.15s;
  -webkit-tap-highlight-color: transparent;
}

.compact-bar-item:hover {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-brand-1);
}

.compact-bar-item:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
}

.compact-bar-item:active {
  transform: scale(0.95);
}

.compact-bar-item.is-active {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-brand-1);
}

.compact-bar-item.is-active:hover,
.compact-bar-item.is-active.is-open,
.compact-bar-item.is-open {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-brand-1);
}

.compact-bar-item.is-active::before {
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

.compact-bar-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  pointer-events: none;
}

.compact-bar-icon :deep(span) {
  display: block;
  width: 24px;
  height: 24px;
  min-width: 24px;
  min-height: 24px;
  margin: 0;
  opacity: 0.9;
  background-size: contain;
}

.compact-bar-item.is-active .compact-bar-icon :deep(span) {
  opacity: 1;
}

@media (min-width: 960px) {
  html.compact-bar.compact-bar-float .CompactBar {
    padding: 0;
    overflow: visible;
  }

  html.compact-bar.compact-bar-float .compact-bar-scroll {
    box-sizing: border-box;
    gap: 2px;
    width: calc(100% + var(--wotaku-compact-rail-padding, 8px) * 2);
    margin-inline: calc(var(--wotaku-compact-rail-padding, 8px) * -1);
    padding-inline: var(--wotaku-compact-rail-padding, 8px);
  }

  html.compact-bar.compact-bar-float .compact-bar-footer {
    padding-top: 4px;
  }

  html.compact-bar.compact-bar-float .compact-bar-item {
    width: 40px;
    height: 40px;
    border-radius: 10px;
  }

  html.compact-bar.compact-bar-float .compact-bar-item.is-active::before {
    left: calc(1px - var(--wotaku-compact-rail-padding, 8px));
    height: 20px;
  }

  html.compact-bar.compact-bar-float .compact-bar-icon,
  html.compact-bar.compact-bar-float .compact-bar-icon :deep(span) {
    width: 20px;
    height: 20px;
    min-width: 20px;
    min-height: 20px;
  }
}

.compact-bar-tooltip {
  position: fixed;
  z-index: 300;
  transform: translateY(-50%);
  padding: 6px 10px;
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 8px;
  background-color: var(--wotaku-c-bg-elv);
  color: var(--wotaku-c-text-1);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
  white-space: nowrap;
  box-shadow: var(--wotaku-shadow-2);
  pointer-events: none;
}

.compact-bar-tooltip-enter-active,
.compact-bar-tooltip-leave-active {
  transition:
    opacity 0.12s ease,
    transform 0.12s ease;
}

.compact-bar-tooltip-enter-from,
.compact-bar-tooltip-leave-to {
  opacity: 0;
  transform: translateY(-50%) translateX(-4px);
}

.compact-bar-flyout {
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
  box-sizing: border-box;
  animation: compact-bar-flyout-in 0.15s ease;
}

@keyframes compact-bar-flyout-in {
  from {
    opacity: 0;
    transform: translateX(-6px);
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.flyout-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

.flyout-link {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 32px;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background-color: transparent;
  color: var(--wotaku-c-text-2);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.4;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  box-sizing: border-box;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.flyout-link:hover,
.flyout-link--parent[aria-expanded='true'] {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-text-1);
}

.flyout-link:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: -2px;
}

.flyout-link.is-active {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-brand-1);
  font-weight: 500;
}

.flyout-link-label {
  flex-grow: 1;
}

.flyout-link-arrow {
  flex-shrink: 0;
  color: var(--wotaku-c-text-3);
  font-size: 14px;
}

.flyout-link--disabled {
  cursor: default;
}

html.effects-disabled .compact-bar-item,
html.effects-disabled .flyout-link,
html.effects-disabled .compact-bar-tooltip-enter-active,
html.effects-disabled .compact-bar-tooltip-leave-active,
html.effects-disabled .compact-bar-flyout {
  transition: none !important;
  animation: none !important;
}
</style>
