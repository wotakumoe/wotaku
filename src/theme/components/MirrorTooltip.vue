<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core'
import { computed, nextTick, ref, watch } from 'vue'
import { resolveFaviconUrl, useFavicons } from '../composables/use-favicons'
import MirrorList, { type MirrorRow } from './MirrorList.vue'
import MobileSheet from './MobileSheet.vue'

const props = withDefaults(
  defineProps<{
    id?: string
    title?: string
    src?: string
    note?: string
    noteType?: string
    mirrors?: string | string[]
  }>(),
  {
    id: '',
    title: 'Mirrors',
    src: '',
    note: '',
    noteType: 'warning',
    mirrors: () => []
  }
)

const NOTE_TYPES = ['info', 'tip', 'warning', 'danger'] as const

const noteClass = computed(
  () =>
    `mirror-note--${NOTE_TYPES.includes(props.noteType as (typeof NOTE_TYPES)[number]) ? props.noteType : 'warning'}`
)

/** Minimal `[text](url)` support for notes (in-wiki + outbound). */
function renderNoteLinks(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return escaped.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, t: string, u: string) => {
    const safeUrl = u.replace(/"/g, '&quot;')
    const safeText = t.replace(/"/g, '&quot;')
    const attrs = /^https?:\/\//i.test(u)
      ? ` href="${safeUrl}" target="_blank" rel="noopener noreferrer"`
      : ` href="${safeUrl}"`
    return `<a${attrs}>${safeText}</a>`
  })
}

const noteHtml = computed(() => renderNoteLinks(props.note))

const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 959px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)
const isOpen = ref(false)
const buttonRef = ref<HTMLElement>()
const triggerRef = ref<HTMLButtonElement>()
const panelRef = ref<HTMLElement>()
const panelStyle = ref<Record<string, string>>({})

const mirrorList = computed<string[]>(() => {
  const raw = props.mirrors
  const list: string[] = Array.isArray(raw)
    ? [...raw]
    : typeof raw === 'string' && raw.trim()
      ? (() => {
          try {
            const parsed: unknown = JSON.parse(raw)
            return Array.isArray(parsed)
              ? parsed.filter((u): u is string => typeof u === 'string')
              : []
          } catch {
            return []
          }
        })()
      : []
  const out: string[] = []
  const seen = new Set<string>()

  for (const u of list) {
    const url = (u ?? '').trim()

    if (!url || seen.has(url)) continue

    seen.add(url)
    out.push(url)
  }

  return out
})

/** Split `name.tld/path` (scheme hidden) so the last domain label (`.app`, `.com`) can be bolded. */
const MAX_URL_CHARS = 32
const MAX_POST_CHARS = 14

function splitUrl(url: string): MirrorRow {
  let pre: string
  let tld: string
  let post: string
  let domain = ''

  try {
    const parsed = new URL(url)
    const host = parsed.host
    domain = host.toLowerCase()
    const displayHost = host.replace(/^www\./i, '')
    const dot = displayHost.lastIndexOf('.')

    if (dot > 0) {
      pre = displayHost.slice(0, dot)
      tld = displayHost.slice(dot)
    } else {
      pre = displayHost
      tld = ''
    }

    post = `${parsed.pathname === '/' ? '/' : parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    pre = url.replace(/^https?:\/\//i, '')
    tld = ''
    post = ''
  }

  const isOnion = domain ? domain.endsWith('.onion') : /\.onion(\/|$)/i.test(url)

  // Middle-truncate long URLs: the TLD/end stays visible, the middle shrinks.
  if (pre.length + tld.length + post.length > MAX_URL_CHARS) {
    const shownPost =
      post.length > MAX_POST_CHARS ? post.slice(0, MAX_POST_CHARS - 1) + '…' : post
    const preBudget = Math.max(10, MAX_URL_CHARS - tld.length - shownPost.length)
    const shownPre = pre.length > preBudget ? pre.slice(0, preBudget - 1) + '…' : pre
    return { key: url, pre: shownPre, tld, post: shownPost, domain, isOnion }
  }

  return { key: url, pre, tld, post, domain, isOnion }
}

const rows = computed<MirrorRow[]>(() => mirrorList.value.map(splitUrl))

const { faviconsEnabled } = useFavicons()
const faviconMap = ref<Record<string, string | null>>({})

async function loadFavicons() {
  if (!faviconsEnabled.value) return

  for (const row of rows.value) {
    if (row.isOnion || !row.domain || faviconMap.value[row.key] !== undefined) {
      continue
    }

    faviconMap.value[row.key] = await resolveFaviconUrl(row.domain)
  }
}

function onFaviconError(key: string) {
  faviconMap.value[key] = null
}

// Fixed-position panel teleported to <body> so table overflow clipping
// (and tab containers) can't cut it off — same approach as icon-tip-popup.
function positionPanel() {
  const btn = buttonRef.value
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

  if (buttonRef.value?.contains(t)) return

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

watch(isOpen, (open) => {
  if (!open) {
    document.removeEventListener('click', onDocumentClick, true)
    document.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('resize', onResize)
    return
  }

  void loadFavicons()

  // Phones present the mirrors in the shared reka drawer.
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
  <span ref="buttonRef" class="mirror-wrapper">
    <button
      ref="triggerRef"
      type="button"
      aria-label="Mirrors"
      class="mirror-btn icon-tip p-0 select-none font-bold cursor-pointer"
      data-tip="Mirrors"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <div class="i-hugeicons:circle-arrow-right-02" />
    </button>
  </span>

  <MobileSheet
    v-if="isMobile"
    v-model:open="isOpen"
    :title="title"
    :return-focus="triggerRef"
    fit-content
    flush
  >
    <template #title-extra>
      <span class="mirror-head-count">{{ rows.length }}</span>
    </template>
    <MirrorList
      :note="note"
      :note-html="noteHtml"
      :note-class="noteClass"
      :rows="rows"
      :favicons-enabled="faviconsEnabled"
      :favicon-map="faviconMap"
      sheet
      @favicon-error="onFaviconError"
      @select="isOpen = false"
    />
  </MobileSheet>

  <Teleport v-if="!isMobile" to="body">
    <Transition name="mirror-panel">
      <div
        v-if="isOpen"
        ref="panelRef"
        class="mirror-panel"
        :style="panelStyle"
        role="dialog"
        :aria-label="`Mirrors for ${title}`"
      >
        <div class="mirror-head">
          <span class="mirror-head-title">{{ title }}</span>
          <span class="mirror-head-count">{{ rows.length }}</span>
        </div>
        <MirrorList
          :note="note"
          :note-html="noteHtml"
          :note-class="noteClass"
          :rows="rows"
          :favicons-enabled="faviconsEnabled"
          :favicon-map="faviconMap"
          @favicon-error="onFaviconError"
          @select="isOpen = false"
        />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mirror-wrapper {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  line-height: 1;
  vertical-align: middle;
}

.mirror-btn {
  color: var(--wotaku-c-brand-1);
}

.mirror-panel {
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

.mirror-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 6px;
  user-select: none;
}

.mirror-head-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 14px;
  font-weight: 600;
  color: var(--wotaku-c-text-1);
}

.mirror-head-count {
  flex: none;
  font-size: 11px;
  font-weight: 600;
  color: var(--wotaku-c-text-3);
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 999px;
  padding: 0 7px;
  line-height: 18px;
}

.mirror-panel-enter-active,
.mirror-panel-leave-active {
  transition:
    opacity 0.15s,
    transform 0.15s cubic-bezier(0.16, 1, 0.3, 1);
}

.mirror-panel-enter-from,
.mirror-panel-leave-to {
  opacity: 0;
  transform: scale(0.95) translateY(4px);
}
</style>
