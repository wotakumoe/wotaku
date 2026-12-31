<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core'
import { computed, nextTick, ref, useSlots, useTemplateRef, watch } from 'vue'
import { resolveFaviconUrl, useFavicons } from '../composables/use-favicons'

import MobileSheet from './MobileSheet.vue'
import { collectRelatedLinks, RelatedContent } from './RelatedContent'

const props = withDefaults(defineProps<{ title?: string; relatedId?: string }>(), {
  title: '',
  relatedId: ''
})

const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 959px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)
const isOpen = ref(false)
const wrapperRef = useTemplateRef<HTMLElement>('wrapper')
const triggerRef = useTemplateRef<HTMLButtonElement>('trigger')
const panelRef = useTemplateRef<HTMLElement>('panel')
const panelStyle = ref<Record<string, string>>({})
const slots = useSlots()
const { faviconsEnabled } = useFavicons()
const faviconMap = ref<Record<string, string | null>>({})

const title = computed(() => props.title.trim() || 'Related')
const headingTitle = computed(() => `${title.value} Related Resources`)

async function loadFavicons() {
  if (!faviconsEnabled.value) return

  for (const link of collectRelatedLinks(slots.default?.() ?? [])) {
    if (link.isOnion || !link.domain || faviconMap.value[link.href] !== undefined)
      continue

    faviconMap.value[link.href] = await resolveFaviconUrl(link.domain)
  }
}

function onFaviconError(href: string) {
  faviconMap.value[href] = null
}

function positionPanel() {
  const btn = wrapperRef.value
  const panel = panelRef.value

  if (!btn || !panel) return

  const rect = btn.getBoundingClientRect()
  const pw = panel.offsetWidth
  const ph = panel.offsetHeight
  const margin = 8
  let left = rect.left + rect.width / 2 - pw / 2
  left = Math.max(margin, Math.min(left, window.innerWidth - pw - margin))
  let top = rect.top - ph - 8

  if (top < margin) top = rect.bottom + 8

  if (top + ph > window.innerHeight - margin) {
    top = Math.max(margin, window.innerHeight - ph - margin)
  }

  panelStyle.value = { left: `${left}px`, top: `${top}px` }
}

function onDocumentClick(e: MouseEvent) {
  const t = e.target as Node | null

  if (!t) return

  if (wrapperRef.value?.contains(t)) return

  if (panelRef.value?.contains(t)) return

  isOpen.value = false
}

function onScroll(e: Event) {
  const t = e.target as Node | null

  if (t && panelRef.value?.contains(t)) return

  isOpen.value = false
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') isOpen.value = false
}

function onResize() {
  if (isOpen.value) positionPanel()
}

function onContentClick(e: MouseEvent) {
  if ((e.target as Element | null)?.closest?.('a[href]')) isOpen.value = false
}

watch(isOpen, (open) => {
  if (!open) {
    document.removeEventListener('click', onDocumentClick, true)
    document.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('resize', onResize)
    return
  }

  void loadFavicons()

  if (isMobile.value) return

  void nextTick(positionPanel)
  document.addEventListener('click', onDocumentClick, true)
  document.addEventListener('scroll', onScroll, true)
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
})

watch(faviconsEnabled, (enabled) => {
  if (enabled && isOpen.value) void loadFavicons()
})
</script>

<template>
  <span ref="wrapper" class="related-wrapper" :data-related-id="relatedId || undefined">
    <button
      ref="trigger"
      type="button"
      :aria-label="
        title === 'Related' ? 'Related resources' : `Related resources for ${title}`
      "
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
      class="related-btn icon-tip p-0 select-none font-bold cursor-pointer"
      data-tip="Related Resources"
      @click="isOpen = !isOpen"
    >
      <span class="i-hugeicons:plus-sign-circle" aria-hidden="true" />
    </button>
  </span>

  <MobileSheet
    v-if="isMobile"
    v-model:open="isOpen"
    :title="headingTitle"
    :return-focus="triggerRef"
    fit-content
    flush
  >
    <div class="related-content related-content--sheet" @click="onContentClick">
      <RelatedContent
        :favicons-enabled="faviconsEnabled"
        :favicon-map="faviconMap"
        @favicon-error="onFaviconError"
      >
        <slot />
      </RelatedContent>
    </div>
  </MobileSheet>

  <Teleport v-if="!isMobile" to="body">
    <Transition name="related-panel">
      <div
        v-if="isOpen"
        ref="panel"
        class="related-panel"
        :style="panelStyle"
        role="dialog"
        :aria-label="`Related resources for ${title}`"
      >
        <div class="related-head">
          <span class="related-head-title">{{ headingTitle }}</span>
        </div>
        <div class="related-scroll">
          <div class="related-content" @click="onContentClick">
            <RelatedContent
              :favicons-enabled="faviconsEnabled"
              :favicon-map="faviconMap"
              @favicon-error="onFaviconError"
            >
              <slot />
            </RelatedContent>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
.related-wrapper {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  line-height: 1;
  vertical-align: middle;
}

.related-btn {
  color: var(--wotaku-c-brand-1);
}

.related-panel {
  position: fixed;
  z-index: 9999;
  width: 282px;
  max-width: calc(100vw - 24px);
  background-color: var(--wotaku-c-bg-elv);
  border: 2px solid #3d3d3d;
  border-radius: 12px;
  box-shadow: var(--wotaku-shadow-3);
  transform-origin: top center;
  overflow: hidden;
}

.related-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 6px;
  user-select: none;
}

.related-head-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 14px;
  font-weight: 600;
  color: var(--wotaku-c-text-1);
}

.related-panel-enter-active,
.related-panel-leave-active {
  transition:
    opacity 0.15s,
    transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
}

.related-panel-enter-from,
.related-panel-leave-to {
  opacity: 0;
  transform: scale(0.95) translateY(4px);
}

.related-scroll {
  max-height: 280px;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding: 4px 8px 10px;
}

.related-content {
  font-size: 13px;
  color: var(--wotaku-c-text-2);
}

.related-content > :first-child {
  margin-top: 0;
}

.related-content > :last-child {
  margin-bottom: 0;
}

.related-content ul {
  list-style: none !important;
  padding: 0 !important;
  margin: 0 !important;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.related-content li {
  display: flex;
  align-items: center;
  gap: 6px;
  border-radius: 8px;
  padding: 2px 4px;
  margin: 0 !important;
  transition: background-color 0.15s;
}

.related-content li:hover {
  background: var(--wotaku-c-default-soft);
}

.related-content li > a {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  font-size: 13px;
  color: var(--wotaku-c-text-2);
  text-decoration: none;
  transition: color 0.15s;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.related-content li:has(> .icon-tip) > a {
  padding-left: 0;
}

.related-content li > a:hover {
  color: var(--wotaku-c-brand-1);
}

.related-content li > .icon-tip {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 6px;
  font-size: 12px;
  color: var(--wotaku-c-text-3);
}

.related-content--sheet {
  padding: 0 20px 20px;
  font-size: 14px;
}

.related-content--sheet ul {
  gap: 4px;
}

.related-content--sheet li {
  padding: 0;
}

.related-content--sheet li > a {
  padding: 12px 10px;
  font-size: 14px;
  border-radius: 10px;
}

.related-content--sheet li:has(> .icon-tip) > a {
  padding-left: 0;
}

.related-content--sheet li > .icon-tip {
  margin-left: 10px;
  width: 14px;
  height: 14px;
  font-size: 14px;
}

.related-content li:has(> a + a) {
  gap: 4px;
}

.related-content li:has(> a + a) > a:first-child,
.related-content--sheet li:has(> a + a) > a:first-child {
  flex: 0 1 auto;
  padding-right: 0;
}

.related-content li > a + a,
.related-content--sheet li > a + a {
  flex: none;
  padding-right: 0;
  padding-left: 0;
}

.related-content li > a > .icon-tip {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  min-width: 14px;
  min-height: 14px;
  font-size: 12px;
  color: var(--wotaku-c-text-3);
}

.related-content li > a > .icon-tip > span {
  width: 14px;
  height: 14px;
  min-width: 0;
  min-height: 0;
}
</style>
