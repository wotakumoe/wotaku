<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { onClickOutside, useEventListener, useMediaQuery, useMounted } from '@vueuse/core'
import { inBrowser } from '@/theme/shared/client'
import { computed, nextTick, ref, watch } from 'vue'
import { useBookmarks } from '../../composables/use-bookmarks'
import MobileSheet from '../MobileSheet.vue'
import BookmarksContent from './BookmarksContent.vue'

const ICON_SIZE = 18

const { bookmarks, enabled } = useBookmarks()
const isOpen = ref(false)
const wrapperRef = ref<HTMLElement>()
const buttonRef = ref<HTMLElement>()
const panelRef = ref<HTMLDialogElement>()
const scrollRef = ref<HTMLElement>()
const showFade = ref(true)
const panelStyle = ref<Record<string, string>>({})
const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 767px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)

onClickOutside(wrapperRef, () => {
  if (isMobile.value) return

  isOpen.value = false
})

function updateFade(el: HTMLElement) {
  const { scrollTop, scrollHeight, clientHeight } = el
  showFade.value = scrollTop + clientHeight < scrollHeight - 4
}

function onScroll() {
  if (scrollRef.value) updateFade(scrollRef.value)
}

function updatePanelPosition() {
  const wrapper = wrapperRef.value
  const button = buttonRef.value
  const panel = panelRef.value

  if (!wrapper || !button || !panel) return

  if (!inBrowser || isMobile.value) {
    panelStyle.value = {}
    return
  }

  const viewportMargin = 12
  const wrapperRect = wrapper.getBoundingClientRect()
  const buttonRect = button.getBoundingClientRect()
  const panelWidth = panel.offsetWidth
  const centeredLeft = buttonRect.left + buttonRect.width / 2 - panelWidth / 2
  const maxLeft = Math.max(
    viewportMargin,
    window.innerWidth - viewportMargin - panelWidth
  )
  const viewportLeft = Math.min(Math.max(centeredLeft, viewportMargin), maxLeft)

  panelStyle.value = {
    '--bookmarks-panel-left': `${viewportLeft - wrapperRect.left}px`,
    '--bookmarks-panel-shift': '0px'
  }
}

watch(isOpen, async (open) => {
  if (!open) {
    panelRef.value?.close()
    return
  }

  showFade.value = true

  if (isMobile.value) return

  await nextTick()
  if (!isOpen.value) return

  openPanel()
  updatePanelPosition()
  onScroll()
})

function openPanel() {
  if (isMobile.value) return

  const panel = panelRef.value
  if (!panel) return

  if (panel.open) return

  panel.show()
}

useEventListener(inBrowser ? window : undefined, 'resize', () => {
  if (isOpen.value && !isMobile.value) {
    openPanel()
    updatePanelPosition()
  }
})

useEventListener(inBrowser ? document : undefined, 'keydown', (event) => {
  if (isMobile.value || event.key !== 'Escape' || event.defaultPrevented || !isOpen.value)
    return

  event.preventDefault()
  isOpen.value = false
  buttonRef.value?.focus({ preventScroll: true })
})
</script>

<template>
  <div v-if="enabled" ref="wrapperRef" class="bookmarks-wrapper">
    <button
      ref="buttonRef"
      type="button"
      class="bookmarks-btn"
      aria-label="Bookmarks"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <span
        class="i-hugeicons:bookmark-01"
        :style="{
          width: `${ICON_SIZE}px`,
          height: `${ICON_SIZE}px`,
          minWidth: `${ICON_SIZE}px`,
          minHeight: `${ICON_SIZE}px`
        }"
        aria-hidden="true"
      />
    </button>

    <Transition name="bookmarks-panel">
      <dialog
        v-if="!isMobile && isOpen"
        ref="panelRef"
        class="bookmarks-panel"
        :style="panelStyle"
        aria-label="Bookmarks"
        @cancel.prevent="isOpen = false"
      >
        <div ref="scrollRef" class="bookmarks-scroll" @scroll.passive="onScroll">
          <BookmarksContent @navigate="isOpen = false" />
        </div>
        <Transition name="bookmarks-fade">
          <div v-if="showFade && bookmarks.length > 0" class="bookmarks-fade-overlay" />
        </Transition>
      </dialog>
    </Transition>

    <MobileSheet
      v-if="isMobile"
      v-model:open="isOpen"
      title="Bookmarks"
      :return-focus="buttonRef"
    >
      <BookmarksContent @navigate="isOpen = false" />
    </MobileSheet>
  </div>
</template>

<style scoped>
.bookmarks-wrapper {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.bookmarks-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--wotaku-c-text-1);
  opacity: 0.55;
  transition:
    opacity 0.25s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.bookmarks-btn:hover,
.bookmarks-btn[aria-expanded='true'],
.bookmarks-btn:focus-visible {
  opacity: 1;
}
.bookmarks-btn:active {
  transform: scale(0.94);
}

.bookmarks-panel {
  position: absolute;
  margin: 0;
  padding: 0;
  max-height: none;
  color: var(--wotaku-c-text-1);
  top: calc(var(--wotaku-nav-height) / 2 + 20px);
  left: var(--bookmarks-panel-left, 50%);
  z-index: 100;
  width: 282px;
  max-width: calc(100vw - 24px);
  --bm-panel-bg: var(--wotaku-c-bg-elv);
  background-color: var(--bm-panel-bg);
  border: 2px solid #3d3d3d;
  border-radius: 12px;
  box-shadow: var(--wotaku-shadow-3);
  transition: background-color 0.5s;
  transform: translateX(var(--bookmarks-panel-shift, -50%));
  transform-origin: top center;
  overflow: hidden;
}

.bookmarks-scroll {
  height: 400px;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding: 20px;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.bookmarks-scroll::-webkit-scrollbar {
  display: none;
}

.bookmarks-fade-overlay {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 56px;
  pointer-events: none;
  background: linear-gradient(to bottom, transparent, var(--bm-panel-bg));
  border-radius: 0 0 12px 12px;
}

.bookmarks-panel-enter-active,
.bookmarks-panel-leave-active {
  transition:
    opacity 0.15s,
    transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
}

.bookmarks-panel-enter-from,
.bookmarks-panel-leave-to {
  opacity: 0;
  transform: translateX(var(--bookmarks-panel-shift, -50%)) scale(0.95) translateY(-4px);
}

.bookmarks-fade-enter-active,
.bookmarks-fade-leave-active {
  transition: opacity 0.2s;
}

.bookmarks-fade-enter-from,
.bookmarks-fade-leave-to {
  opacity: 0;
}
</style>
