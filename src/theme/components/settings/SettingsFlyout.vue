<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type { NavActionsPlacement } from '../../shared/nav-actions'
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    placement?: NavActionsPlacement
  }>(),
  { placement: 'navbar' }
)

const open = ref(false)
const el = ref<HTMLElement>()
const button = ref<HTMLElement>()
const menu = ref<HTMLElement>()
const menuStyle = ref<Record<string, string>>({})
let menuObserver: MutationObserver | undefined
let menuUpdateFrame: number | undefined
let menuSettleTimer: ReturnType<typeof setTimeout> | undefined

function clearSettleTimer() {
  if (menuSettleTimer !== undefined) {
    clearTimeout(menuSettleTimer)
    menuSettleTimer = undefined
  }
}

function scheduleSettleUpdate() {
  if (menuSettleTimer !== undefined) return

  menuSettleTimer = setTimeout(() => {
    menuSettleTimer = undefined
    if (open.value) updateMenuPosition(true)
  }, 220)
}

function scheduleMenuUpdate() {
  if (menuUpdateFrame !== undefined) return

  menuUpdateFrame = requestAnimationFrame(() => {
    menuUpdateFrame = undefined
    if (!menu.value) return
    updateMenuPosition(!open.value)
  })
}

function toggle() {
  open.value = !open.value
  clearSettleTimer()

  if (open.value) {
    void nextTick(() => {
      if (open.value) updateMenuPosition(true)
    })
  }
}

function applyMenuStyle(next: Record<string, string>) {
  const current = menuStyle.value
  const keys = Object.keys(next)

  if (
    keys.length === Object.keys(current).length &&
    keys.every((key) => current[key] === next[key])
  ) {
    return
  }

  menuStyle.value = next
}

function updateMenuPosition(allowMoveDown = true) {
  if (!el.value || !button.value || !menu.value) return

  const viewportMargin = 12
  const elRect = el.value.getBoundingClientRect()
  const buttonRect = button.value.getBoundingClientRect()

  if (props.placement === 'sidebar') {
    const sidebar = el.value.closest<HTMLElement>('.WotakuSidebar')
    const menuHeight = menu.value.offsetHeight
    const anchorRight = sidebar?.getBoundingClientRect().right ?? elRect.right
    const top = Math.min(
      Math.max(8, buttonRect.top),
      Math.max(8, window.innerHeight - menuHeight - 8)
    )
    const currentTop = menu.value.getBoundingClientRect().top

    if (allowMoveDown === false && top > currentTop + 0.5) {
      scheduleSettleUpdate()
      return
    }

    clearSettleTimer()
    applyMenuStyle({
      '--settings-menu-left': `${anchorRight + 10 - elRect.left}px`,
      '--settings-menu-top': '',
      '--settings-menu-bottom': `${elRect.bottom - (top + menuHeight)}px`,
      '--settings-menu-shift': '0px'
    })
    return
  }

  const menuWidth = menu.value.offsetWidth
  const centeredLeft = buttonRect.left + buttonRect.width / 2 - menuWidth / 2
  const maxLeft = Math.max(viewportMargin, window.innerWidth - viewportMargin - menuWidth)
  const viewportLeft = Math.min(Math.max(centeredLeft, viewportMargin), maxLeft)

  applyMenuStyle({
    '--settings-menu-left': `${viewportLeft - elRect.left}px`,
    '--settings-menu-top': '',
    '--settings-menu-shift': '0px'
  })
}

function onPointerDown(e: PointerEvent) {
  if (!el.value || !(e.target instanceof Node) || !el.value.contains(e.target)) {
    open.value = false
  }
}

function onDocClick(e: MouseEvent) {
  // Pointer clicks are handled on pointerdown.
  if (e.detail !== 0) return

  if (!el.value || !(e.target instanceof Node) || !el.value.contains(e.target)) {
    open.value = false
  }
}

function onResize() {
  if (open.value) updateMenuPosition(true)
}

function onKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.key !== 'Escape' || !open.value) return

  event.preventDefault()
  open.value = false
  button.value?.focus({ preventScroll: true })
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('click', onDocClick, true)
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onResize)

  const content = menu.value?.querySelector<HTMLElement>('.WotakuMenu')

  if (content) {
    menuObserver = new MutationObserver(scheduleMenuUpdate)
    menuObserver.observe(content, {
      attributes: true,
      childList: true,
      subtree: true
    })
  }

  updateMenuPosition(true)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('click', onDocClick, true)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onResize)
  menuObserver?.disconnect()
  clearSettleTimer()

  if (menuUpdateFrame !== undefined) {
    cancelAnimationFrame(menuUpdateFrame)
    menuUpdateFrame = undefined
  }
})
</script>

<template>
  <div
    ref="el"
    class="WotakuFlyout"
    :class="{ 'WotakuFlyout--sidebar': placement === 'sidebar' }"
  >
    <button
      ref="button"
      type="button"
      class="button"
      :aria-expanded="open"
      aria-label="Settings"
      @click="toggle"
    >
      <span class="text">
        <span class="i-hugeicons:cog option-icon" />
      </span>
    </button>

    <div ref="menu" class="menu" :class="{ 'menu--open': open }" :style="menuStyle">
      <div class="WotakuMenu">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.WotakuFlyout {
  position: relative;
}

.button {
  display: flex;
  align-items: center;
  padding: 0 12px;
  height: var(--wotaku-nav-height);
  color: var(--wotaku-c-text-1);
  transition: color 0.5s;
}

.text {
  display: flex;
  align-items: center;
  line-height: var(--wotaku-nav-height);
}

.option-icon {
  font-size: 16px;
}

.menu {
  position: absolute;
  top: var(--settings-menu-top, calc(var(--wotaku-nav-height) / 2 + 20px));
  left: var(--settings-menu-left, 50%);
  z-index: 100;
  max-width: calc(100vw - 24px);
  transform: translateX(var(--settings-menu-shift, -50%));
  transform-origin: top center;
  visibility: hidden;
  pointer-events: none;
}

.menu--open {
  visibility: visible;
  pointer-events: auto;
}

.WotakuFlyout--sidebar .menu {
  top: auto;
  bottom: var(--settings-menu-bottom, 0px);
  transform-origin: bottom left;
}

.WotakuFlyout--sidebar .WotakuMenu {
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
}

.WotakuMenu {
  border-radius: 12px;
  padding: 12px;
  width: 300px;
  max-width: 100%;
  border: 2px solid #3d3d3d;
  background-color: var(--wotaku-c-bg-elv);
  box-shadow: var(--wotaku-shadow-3);
  transition: background-color 0.5s;
  max-height: calc(100vh - var(--wotaku-nav-height));
  max-height: calc(100dvh - var(--wotaku-nav-height));
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
