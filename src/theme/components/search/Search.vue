<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script lang="ts" setup>
import type { SearchResult } from 'minisearch'
import { dataSymbol, inBrowser, useRouter } from '@/theme/shared/client'
import pages from '@wotaku/pages'
import type * as DefaultTheme from '@/shared/types/default-theme'
import {
  computed,
  createApp,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  type Ref,
  ref,
  shallowRef,
  watch,
  watchEffect
} from 'vue'
// @ts-ignore
import { pathToFile } from '../../shared/runtime/utils'
// @ts-ignore
import { RouterSymbol } from '../../shared/runtime/router'

import {
  computedAsync,
  onKeyStroke,
  useEventListener,
  useMediaQuery,
  useMounted,
  useScrollLock,
  useSessionStorage,
  watchDebounced
} from '@vueuse/core'
import { useFocusTrap } from '@vueuse/integrations/useFocusTrap'
import { AnimatePresence } from 'motion-v'

// @ts-ignore
import localSearchIndex from '@localSearchIndex'

import FloatingVue from 'floating-vue'
import Mark from 'mark.js/dist/mark.es6.js'
import { sidebar } from '../../../shared/constants'
import { LRUCache } from '../../shared/search/lru-cache'
import { createSearchTranslate } from '../../shared/search/translation'
import { useData } from '../../composables/base/data'
import { useEffects } from '../../composables/use-effects'
import { applyFavicons, useFavicons } from '../../composables/use-favicons'
import { registerGlobalComponents } from '../../shared/global-components'
import { tablePreviewSymbol } from '../../shared/table-preview'
import type { PageLink } from '../../../build/vite/url-search-plugin'
import {
  excerptPreload,
  ribbonStyle,
  saveHistoryEnabled,
  searchHistory,
  type SearchHistoryEntry,
  searchMode,
  searchResultHighlightMode,
  type SearchSortMode,
  shortSearchPath,
  showDetailedList
} from '../../shared/search-state'
import { installStaticTooltip } from '../../composables/extension-repos/use-tooltip'
import { enhanceAppWithTabs } from '../plugin-tabs/index'

import type {
  FooterTranslations,
  ModalTranslations,
  PageGroupCount,
  Result,
  SearchWorkerRequest,
  TextSearchWorkerPayload,
  UrlResult,
  UrlSearchWorkerPayload
} from '../../shared/search/types'

import {
  buildResultHref,
  decodeHtml,
  escapeHtml,
  formMarkRegex,
  getDocAnchor,
  getDocId,
  getPageCrumbs,
  getPageKey,
  getPageLabel,
  getPageOrder,
  getPageOrderEntries,
  getSearchResultHref,
  hasExcerptPreview,
  highlightUrl,
  nextFrame,
  type SearchPageMeta,
  stripNonCloneable,
  toHistoryPathHtml
} from '../../shared/search/utils'

import { useSearchMotion } from '../../composables/search/search-motion'

import SearchBar from './SearchBar.vue'
import SearchEmptyState from './SearchEmptyState.vue'
import SearchFrame from './SearchFrame.vue'
import SearchHistory from './SearchHistory.vue'
import SearchKeyboardShortcuts from './SearchKeyboardShortcuts.vue'
import SearchPagination from './SearchPagination.vue'
import SearchPath from './SearchPath.vue'
import SearchRibbon from './SearchRibbon.vue'
import SearchSettings from './SearchSettings.vue'

const showSearch = defineModel<boolean>()

const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 959px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)

const el = shallowRef<HTMLElement>()
const resultsEl = shallowRef<HTMLElement>()
const searchBarRef = ref<InstanceType<typeof SearchBar>>()
const ribbonRef = ref<InstanceType<typeof SearchRibbon>>()

/* Refs exposed by SearchBar */
const searchInput = computed(
  () => searchBarRef.value?.searchInput as HTMLInputElement | undefined
)
const mobileSettingsButtonRef = ref<HTMLButtonElement>()
const settingsButtonRef = computed(() =>
  isMobile.value
    ? mobileSettingsButtonRef.value
    : (searchBarRef.value?.settingsButtonRef as HTMLButtonElement | undefined)
)

/* Search */
const searchIndexData = shallowRef(localSearchIndex)
const searchIndexVersion = ref(0)

// @ts-ignore
if (import.meta.hot) {
  // @ts-ignore
  import.meta.hot.accept('@localSearchIndex', (m) => {
    if (m) {
      searchIndexData.value = m.default
      searchIndexVersion.value++
    }
  })
}

const wotakuData = useData()
const { activate, deactivate } = useFocusTrap(el, {
  allowOutsideClick: true,
  clickOutsideDeactivates: true,
  escapeDeactivates: false,
  returnFocusOnDeactivate: true,
  initialFocus: () => searchInput.value
})
const { localeIndex, theme } = wotakuData

const disableQueryPersistence = computed(() => {
  return (
    theme.value.search?.provider === 'local' &&
    theme.value.search.options?.disableQueryPersistence === true
  )
})

const filterText = disableQueryPersistence.value
  ? ref('')
  : useSessionStorage('wotaku:local-search-filter', '')

const { effectsEnabled: searchAnimationsEnabled } = useEffects()
const { faviconsEnabled } = useFavicons()
const showKeyboardShortcuts = computed(() => !filterText.value)

// Motion config
const {
  searchMotionDiv,
  searchMotionForm,
  searchMotionLi,
  backdropMotion,
  shellMotion,
  formMotion,
  ribbonMotion,
  emptyStateMotion,
  resultMotion,
  excerptMotion,
  footerMotion
} = useSearchMotion(searchAnimationsEnabled)

const urlFilterDebounced = ref(filterText.value)
let urlDebounceTimer: ReturnType<typeof setTimeout> | undefined
watch(filterText, (v) => {
  clearTimeout(urlDebounceTimer)

  if (!v) {
    urlFilterDebounced.value = ''
    return
  }

  urlDebounceTimer = setTimeout(() => {
    urlFilterDebounced.value = v
  }, 60)
})
onBeforeUnmount(() => clearTimeout(urlDebounceTimer))

const matchExact = computed(() => searchMode.value === 'exact')
const urlSearchMode = computed(() => searchMode.value === 'url')

const showHistory = computed(() => !filterText.value && searchHistory.value.length > 0)

function saveToHistory(
  query: string,
  mode: SearchSortMode,
  path?: string[],
  href?: string,
  resultText?: string
) {
  const trimmed = query.trim()

  if (!trimmed || !saveHistoryEnabled.value) return

  const pathKey = (path ?? []).join('\n')
  searchHistory.value = [
    { query: trimmed, mode, path, href, resultText },
    ...searchHistory.value.filter(
      (h) =>
        !(h.query === trimmed && h.mode === mode && (h.path ?? []).join('\n') === pathKey)
    )
  ]
}

function removeFromHistory(index: number) {
  searchHistory.value = searchHistory.value.filter((_, i) => i !== index)
}

function applyHistory(entry: SearchHistoryEntry) {
  if (entry.href) {
    window.dispatchEvent(
      new CustomEvent('search-nav', {
        detail: { query: entry.query, resultText: entry.resultText }
      })
    )
    router.go(entry.href)
    showSearch.value = false
    return
  }

  searchMode.value = entry.mode
  filterText.value = entry.query
  nextTick(() => focusSearchInput(false))
}

// Settings popup
const showSettingsPopup = ref(false)

const urlMatches = shallowRef<PageLink[]>([])
const urlPageGroupCounts = shallowRef<PageGroupCount[]>([])

const URL_PAGE_SIZE = 25
const urlPage = ref(1)
const urlActivePageFilter = ref<string | null>(null)

const urlPageGroups = computed(() =>
  urlPageGroupCounts.value
    .map((group) => ({
      key: group.key,
      label: getPageLabel(group.key, pageMeta),
      count: group.count
    }))
    .sort((a, b) => getPageOrder(a.key, pageMeta) - getPageOrder(b.key, pageMeta))
)

const urlFilteredMatches = computed((): PageLink[] => {
  if (!urlActivePageFilter.value) return urlMatches.value

  return urlMatches.value.filter((l) => l.pageId === urlActivePageFilter.value)
})

const urlTotalPages = computed(() =>
  Math.max(1, Math.ceil(urlFilteredMatches.value.length / URL_PAGE_SIZE))
)

const urlCurrentPage = computed(() => Math.min(urlPage.value, urlTotalPages.value))

const filteredUrlResults = computed((): UrlResult[] => {
  const matches = urlFilteredMatches.value
  const start = (urlCurrentPage.value - 1) * URL_PAGE_SIZE
  const end = start + URL_PAGE_SIZE
  const out: UrlResult[] = []
  const query = urlFilterDebounced.value.trim()

  for (let i = start; i < end && i < matches.length; i++) {
    const link = matches[i]
    out.push({
      href: link.href,
      linkText: link.linkText,
      pageId: link.pageId,
      anchor: link.anchor,
      titles: link.titles,
      tabs: link.tabs,
      tables: link.tables,
      row: link.row,
      list: link.list,
      mirror: link.mirror,
      related: link.related,
      highlighted: highlightUrl(link.href, query)
    })
  }

  return out
})

const urlPageList = computed<(number | '…')[]>(() => {
  const total = urlTotalPages.value
  const current = urlCurrentPage.value

  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const pages: (number | '…')[] = [1]
  const left = Math.max(2, current - 1)
  const right = Math.min(total - 1, current + 1)

  if (left > 2) pages.push('…')

  for (let p = left; p <= right; p++) pages.push(p)

  if (right < total - 1) pages.push('…')

  pages.push(total)
  return pages
})

function goToUrlPage(p: number) {
  const target = Math.min(Math.max(1, p), urlTotalPages.value)

  if (target === urlCurrentPage.value) return

  urlPage.value = target
  selectedIndex.value = filteredUrlResults.value.length ? 1 : -1
  nextTick(() => {
    if (resultsEl.value) resultsEl.value.scrollTop = 0

    scrollToSelectedResult()
  })
}

watch([urlFilterDebounced, urlActivePageFilter], () => {
  urlPage.value = 1
})

watch(urlMatches, () => {
  if (
    urlActivePageFilter.value &&
    !urlPageGroups.value.some((g) => g.key === urlActivePageFilter.value)
  ) {
    urlActivePageFilter.value = null
  }
})

watch(urlSearchMode, (active) => {
  if (!active) {
    urlActivePageFilter.value = null
    urlPage.value = 1
  }
})

function setUrlPageFilter(key: string | null) {
  urlActivePageFilter.value = urlActivePageFilter.value === key ? null : key
  urlPage.value = 1
  selectedIndex.value = filteredUrlResults.value.length ? 1 : -1
  nextTick(() => {
    if (resultsEl.value) resultsEl.value.scrollTop = 0

    scrollToSelectedResult()
  })
}

const disableDetailedView = computed(() => {
  return (
    theme.value.search?.provider === 'local' &&
    theme.value.search.options?.detailedView === false
  )
})

const buttonText = computed(() => {
  const options = theme.value.search?.options
  return (
    options?.locales?.[localeIndex.value]?.translations?.button?.buttonText ||
    options?.translations?.button?.buttonText ||
    'Search'
  )
})

watchEffect(() => {
  if (disableDetailedView.value) {
    showDetailedList.value = false
  }
})

const results: Ref<(SearchResult & Result)[]> = shallowRef([])
const currentTerms = shallowRef(new Set<string>())
const enableNoResults = ref(false)
const textSearchLoading = ref(false)
const urlSearchLoading = ref(false)
const searchLoading = computed(() =>
  urlSearchMode.value ? urlSearchLoading.value : textSearchLoading.value
)

const pageMeta = (() => {
  const map = new Map<string, SearchPageMeta>()
  let order = 0
  const stripIcon = (text: string) =>
    text
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  const walk = (items: DefaultTheme.SidebarItem[], ancestors: string[]) => {
    for (const item of items) {
      const label = stripIcon(item.text ?? item.link ?? '')
      const childAncestors = label ? [...ancestors, label] : ancestors

      if (item.link) {
        const key = item.link.replace(/\/$/, '')
        const fallbackLabel = stripIcon(key)

        if (!map.has(key)) {
          map.set(key, {
            label: label || fallbackLabel,
            order: order++,
            crumbs: childAncestors.length ? childAncestors : [fallbackLabel]
          })
        }
      }

      if (item.items) walk(item.items, childAncestors)
    }
  }
  walk(sidebar as DefaultTheme.SidebarItem[], [])
  return map
})()

function pathSegmentText(html: string) {
  return decodeHtml(html.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizePathSegments(segments: string[]) {
  const out: string[] = []

  for (const segment of segments) {
    const html = segment?.trim()

    if (!html) continue

    const text = pathSegmentText(html).toLowerCase()

    if (out.length && pathSegmentText(out[out.length - 1]).toLowerCase() === text) {
      continue
    }

    out.push(html)
  }

  return out
}

function getPagePathCrumbs(pageId: string) {
  if (shortSearchPath.value) return []

  return getPageCrumbs(getPageKey(pageId), pageMeta).map(escapeHtml)
}

function getResultPath(item: Pick<Result, 'id' | 'titles' | 'title'>) {
  const pageKey = getPageKey(String(item.id))
  const crumbs = getPagePathCrumbs(pageKey)
  return normalizePathSegments([...crumbs, ...item.titles, item.title])
}

function getUrlResultPath(item: Pick<UrlResult, 'pageId' | 'titles' | 'linkText'>) {
  const crumbs = getPagePathCrumbs(item.pageId)
  return normalizePathSegments([...crumbs, ...item.titles, item.linkText])
}

interface SearchPathIcon {
  class: string
  title?: string
  label?: string
  tooltip?: boolean
}

function getResultPathIcons(
  item: Pick<Result, 'related' | 'tooltip' | 'tooltipLabel'>
): SearchPathIcon[] {
  const icons: SearchPathIcon[] = []

  if (item.related) {
    icons.push({
      class: 'i-hugeicons:plus-sign-circle related-result-icon',
      title: 'Related',
      label: 'Related'
    })
  }

  if (item.tooltip) {
    const label = item.tooltipLabel
      ? `Matched in tooltip: ${item.tooltipLabel}`
      : 'Matched in tooltip'
    icons.push({
      class: 'i-hugeicons:info tooltip-result-icon',
      title: label,
      label,
      tooltip: true
    })
  }

  return icons
}

function getUrlResultPathIcons(
  item: Pick<UrlResult, 'mirror' | 'related'>
): SearchPathIcon[] {
  const icons: SearchPathIcon[] = []

  if (item.mirror) {
    icons.push({
      class: 'i-hugeicons:circle-arrow-right-02 url-mirror-icon',
      title: 'Mirror',
      label: 'Mirror'
    })
  }

  if (item.related) {
    icons.push({
      class: 'i-hugeicons:plus-sign-circle url-related-icon',
      title: 'Related',
      label: 'Related'
    })
  }

  return icons
}

function getPathLabel(segments: string[]) {
  return segments.map(pathSegmentText).filter(Boolean).join(' > ')
}

function getHistoryPath(segments: string[]) {
  return segments.map(toHistoryPathHtml).filter(Boolean)
}

const activePageFilter = ref<string | null>(null)
const searchWorkerReady = ref(false)
const searchWorkerConfigKey = computed(() => JSON.stringify(getMiniSearchWorkerConfig()))

let searchWorker: Worker | undefined
let searchWorkerRequestId = 0
let loadedWorkerIndexKey = ''
let preloadedSearchDataKey = ''
let preloadSearchDataRequest: { key: string; promise: Promise<void> } | undefined
const searchWorkerRequests = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (reason?: unknown) => void }
>()

function getMiniSearchWorkerConfig() {
  const miniSearch =
    theme.value.search?.provider === 'local'
      ? theme.value.search.options?.miniSearch
      : undefined
  const rawSearchOptions = miniSearch?.searchOptions as
    | Record<string, unknown>
    | undefined
  return {
    options: stripNonCloneable(miniSearch?.options) as
      | Record<string, unknown>
      | undefined,
    searchOptions: stripNonCloneable(rawSearchOptions) as
      | Record<string, unknown>
      | undefined,
    useDefaultBoostDocument: typeof rawSearchOptions?.boostDocument === 'function'
  }
}

async function preloadSearchData(
  localeIndexValue: string,
  indexVersion: number,
  configKey: string
) {
  const workerIndexKey = `${localeIndexValue}\n${indexVersion}\n${configKey}`

  if (preloadedSearchDataKey === workerIndexKey) return

  if (preloadSearchDataRequest?.key === workerIndexKey) {
    await preloadSearchDataRequest.promise
    return
  }

  const promise = (async () => {
    if (loadedWorkerIndexKey !== workerIndexKey) {
      const indexJson = (await searchIndexData.value[localeIndexValue]?.())?.default
      await postSearchWorker<void>({
        type: 'load-index',
        localeIndex: localeIndexValue,
        indexJson,
        indexVersion,
        config: getMiniSearchWorkerConfig()
      })
      loadedWorkerIndexKey = workerIndexKey
    }

    await postSearchWorker<void>({
      type: 'preload-metadata',
      pageOrderEntries: getPageOrderEntries(pageMeta)
    })
    preloadedSearchDataKey = workerIndexKey
  })()

  preloadSearchDataRequest = { key: workerIndexKey, promise }

  try {
    await promise
  } finally {
    if (preloadSearchDataRequest?.promise === promise) {
      preloadSearchDataRequest = undefined
    }
  }
}

function ensureSearchWorker() {
  if (!inBrowser || searchWorker) return searchWorker

  try {
    searchWorker = new Worker(
      new URL('../../shared/workers/search-worker.ts', import.meta.url),
      { type: 'module' }
    )
  } catch (error) {
    console.error('[search] failed to start search worker', error)
    return
  }

  searchWorker.onmessage = (event: MessageEvent) => {
    const data = event.data as {
      id: number
      type: string
      payload?: unknown
      error?: string
    }
    const request = searchWorkerRequests.get(data.id)

    if (!request) return

    searchWorkerRequests.delete(data.id)

    if (data.type.endsWith(':error')) {
      request.reject(new Error(data.error ?? 'Search worker failed'))
    } else {
      request.resolve(data.payload)
    }
  }
  searchWorker.onerror = (event) => {
    console.error('[search] search worker error', event)
  }
  searchWorkerReady.value = true
  return searchWorker
}

function postSearchWorker<T>(message: SearchWorkerRequest) {
  const worker = ensureSearchWorker()

  if (!worker) return Promise.reject(new Error('Search worker is unavailable'))

  const id = ++searchWorkerRequestId
  return new Promise<T>((resolve, reject) => {
    searchWorkerRequests.set(id, {
      resolve: (value) => resolve(value as T),
      reject
    })
    worker.postMessage({ ...message, id })
  })
}

onMounted(() => {
  ensureSearchWorker()
})

onBeforeUnmount(() => {
  searchWorker?.terminate()
  searchWorker = undefined
  loadedWorkerIndexKey = ''
  preloadedSearchDataKey = ''
  preloadSearchDataRequest = undefined
  searchWorkerReady.value = false

  for (const request of searchWorkerRequests.values()) {
    request.reject(new Error('Search worker was terminated'))
  }

  searchWorkerRequests.clear()
})

// Watch: preload search data when search opens
watch(
  () =>
    [
      searchWorkerReady.value,
      showSearch.value,
      localeIndex.value,
      searchIndexVersion.value,
      searchWorkerConfigKey.value
    ] as const,
  async ([ready, isOpen, localeIndexValue, indexVersion, configKey]) => {
    if (!ready || !isOpen) return

    try {
      await preloadSearchData(localeIndexValue, indexVersion, configKey)
    } catch (error) {
      console.error('[search] search data preload failed', error)
    }
  },
  { immediate: true }
)

// Watch: URL search
watch(
  () =>
    [
      searchWorkerReady.value,
      showSearch.value,
      urlSearchMode.value,
      urlFilterDebounced.value
    ] as const,
  async ([ready, isOpen, active, query], _old, onCleanup) => {
    let canceled = false
    onCleanup(() => {
      canceled = true
    })

    if (!active || !isOpen || !query.trim()) {
      urlMatches.value = []
      urlPageGroupCounts.value = []
      urlSearchLoading.value = false
      return
    }

    if (!ready) {
      urlSearchLoading.value = false
      return
    }

    urlSearchLoading.value = true

    try {
      const payload = await postSearchWorker<UrlSearchWorkerPayload>({
        type: 'url-search',
        query,
        pageOrderEntries: getPageOrderEntries(pageMeta)
      })

      if (canceled) return

      urlMatches.value = payload.matches
      urlPageGroupCounts.value = payload.pageGroups
      urlSearchLoading.value = false
    } catch (error) {
      if (!canceled) {
        console.error('[search] URL search worker request failed', error)
        urlMatches.value = []
        urlPageGroupCounts.value = []
        urlSearchLoading.value = false
      }
    }
  },
  { immediate: true }
)

// Page groups computed
const pageGroups = computed(() => {
  const map = new Map<string, { key: string; label: string; count: number }>()

  for (const r of results.value) {
    const key = getPageKey(r.id)
    const existing = map.get(key)

    if (existing) existing.count++
    else map.set(key, { key, label: getPageLabel(key, pageMeta), count: 1 })
  }

  return [...map.values()].sort(
    (a, b) => getPageOrder(a.key, pageMeta) - getPageOrder(b.key, pageMeta)
  )
})

const filteredResults = computed(() => {
  if (!activePageFilter.value) return results.value

  return results.value.filter((r) => getPageKey(r.id) === activePageFilter.value)
})

// Normal pagination
const NORMAL_PAGE_SIZE = URL_PAGE_SIZE
const normalPage = ref(1)
const normalTotalPages = computed(() =>
  Math.max(1, Math.ceil(filteredResults.value.length / NORMAL_PAGE_SIZE))
)
const normalCurrentPage = computed(() =>
  Math.min(normalPage.value, normalTotalPages.value)
)

const pagedResults = computed(() => {
  const start = (normalCurrentPage.value - 1) * NORMAL_PAGE_SIZE
  return filteredResults.value.slice(start, start + NORMAL_PAGE_SIZE)
})

const normalPageList = computed<(number | '…')[]>(() => {
  const total = normalTotalPages.value
  const current = normalCurrentPage.value

  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const pages: (number | '…')[] = [1]
  const left = Math.max(2, current - 1)
  const right = Math.min(total - 1, current + 1)

  if (left > 2) pages.push('…')

  for (let p = left; p <= right; p++) pages.push(p)

  if (right < total - 1) pages.push('…')

  pages.push(total)
  return pages
})

function goToNormalPage(p: number) {
  const target = Math.min(Math.max(1, p), normalTotalPages.value)

  if (target === normalCurrentPage.value) return

  normalPage.value = target
  selectedIndex.value = pagedResults.value.length ? 1 : -1
  nextTick(() => {
    if (resultsEl.value) resultsEl.value.scrollTop = 0

    scrollToSelectedResult()
    reapplyHighlights()
    void buildVisibleExcerpts()
  })
}

function setPageFilter(key: string | null) {
  activePageFilter.value = activePageFilter.value === key ? null : key
  normalPage.value = 1
  selectedIndex.value = filteredResults.value.length ? 1 : -1
  nextTick(() => {
    if (resultsEl.value) resultsEl.value.scrollTop = 0

    scrollToSelectedResult()
    reapplyHighlights()
    void buildVisibleExcerpts()
  })
}

// Mark.js & excerpts
const mark = computedAsync(async () => {
  if (!resultsEl.value) return

  return markRaw(new Mark(resultsEl.value))
}, null)

const cache = new LRUCache<string, Map<string, string>>(120)
const inFlightExcerpts = new Map<string, Promise<void>>()
const excerptCache = new LRUCache<string, unknown>(24)

function getPreviewTarget(excerpt: HTMLElement, result: HTMLElement) {
  const rowKey = result.dataset.previewRow

  if (rowKey) {
    return excerpt.querySelector<HTMLElement>(
      `[data-preview-row-key="${CSS.escape(rowKey)}"]`
    )
  }

  const listKey = result.dataset.previewList

  if (listKey) {
    return excerpt.querySelector<HTMLElement>(
      `li[data-preview-list-key="${CSS.escape(listKey)}"]`
    )
  }

  return null
}

function decoratePreviewTargets() {
  const root = resultsEl.value

  if (!root) return

  for (const result of root.querySelectorAll<HTMLElement>('.result')) {
    const excerpt = result.querySelector<HTMLElement>('.excerpt')

    if (!excerpt) continue

    excerpt
      .querySelectorAll<HTMLElement>('.preview-target')
      .forEach((target) => target.classList.remove('preview-target'))

    const target = getPreviewTarget(excerpt, result)

    if (target) target.classList.add('preview-target')
  }
}

function decorateRelatedPreviews() {
  const root = resultsEl.value

  if (!root) return

  for (const result of root.querySelectorAll<HTMLElement>('.result[data-related]')) {
    const excerpt = result.querySelector<HTMLElement>('.excerpt')

    if (!excerpt) continue

    const scope = getPreviewTarget(excerpt, result) ?? excerpt

    scope
      .querySelectorAll<HTMLElement>('.related-preview-tag')
      .forEach((tag) => tag.remove())

    const relatedId = result.dataset.related
    const relatedLabel = result.dataset.relatedLabel

    if (!relatedId || !relatedLabel) continue

    const wrapper = scope.querySelector<HTMLElement>(
      `.related-wrapper[data-related-id="${CSS.escape(relatedId)}"]`
    )

    if (!wrapper) continue

    const tag = document.createElement('span')
    tag.className = 'related-preview-tag'
    tag.textContent = relatedLabel
    wrapper.after(tag)
  }
}

function getTooltipPreviewSnippet(text: string, terms: Set<string>) {
  const normalized = text.replace(/\s+/g, ' ').trim()

  if (!normalized) return ''

  const lower = normalized.toLowerCase()
  const sortedTerms = [...terms].sort((a, b) => b.length - a.length)
  let matchIndex = -1
  let matchLength = 0

  for (const term of sortedTerms) {
    const needle = term.toLowerCase()
    const index = lower.indexOf(needle)

    if (index >= 0 && (matchIndex === -1 || index < matchIndex)) {
      matchIndex = index
      matchLength = needle.length
    }
  }

  if (matchIndex === -1) return normalized.slice(0, 120)

  let start = Math.max(0, matchIndex - 32)
  let end = Math.min(normalized.length, matchIndex + matchLength + 48)

  if (start > 0) {
    const space = normalized.indexOf(' ', start)

    if (space >= 0 && space < matchIndex) start = space + 1
  }

  if (end < normalized.length) {
    const space = normalized.lastIndexOf(' ', end)

    if (space > matchIndex + matchLength) end = space
  }

  let snippet = normalized.slice(start, end).trim()

  if (start > 0) snippet = '…' + snippet
  if (end < normalized.length) snippet = snippet + '…'
  return snippet
}

function decorateTooltipPreviews() {
  const root = resultsEl.value

  if (!root) return

  for (const result of root.querySelectorAll<HTMLElement>('.result')) {
    const excerpt = result.querySelector<HTMLElement>('.excerpt')

    if (!excerpt) continue

    excerpt
      .querySelectorAll<HTMLElement>('.tooltip-preview-row')
      .forEach((row) => row.classList.remove('tooltip-preview-row'))
    excerpt
      .querySelectorAll<HTMLElement>('.tooltip-preview-tag')
      .forEach((tag) => tag.remove())

    if (!result.dataset.tooltip) continue

    const target = getPreviewTarget(excerpt, result)
    const scope = target ?? excerpt

    if (target) target.classList.add('tooltip-preview-row')

    const label = result.dataset.tooltipLabel || result.dataset.tooltip
    const snippet = getTooltipPreviewSnippet(
      result.dataset.tooltipText ?? '',
      currentTerms.value
    )
    const triggers = [
      ...scope.querySelectorAll<HTMLElement>(
        '.v-popper--theme-wotaku-tooltip, .tooltip-mobile'
      )
    ]
    const trigger =
      triggers.find(
        (element) =>
          element.querySelector('button')?.getAttribute('aria-label') ===
          `More information about ${label}`
      ) ?? triggers[0]

    const tag = document.createElement('span')
    tag.className = 'tooltip-preview-tag'
    tag.dataset.tooltipLabel = label ?? ''
    tag.textContent = snippet ? `Tooltip: ${snippet}` : `Tooltip: ${label ?? ''}`
    tag.title = label ? `Matched in tooltip: ${label}` : 'Matched in tooltip'

    if (trigger) {
      trigger.after(tag)
    } else {
      const host = target?.matches('li')
        ? target
        : (target?.querySelector<HTMLElement>('td') ?? target ?? scope)
      host.append(tag)
    }
  }
}

function decoratePreviews() {
  decoratePreviewTargets()
  decorateRelatedPreviews()
  decorateTooltipPreviews()
}

async function reapplyHighlights() {
  decoratePreviews()

  if (!showDetailedList.value || !currentTerms.value.size) {
    centerExcerptsUntilSettled()
    return
  }

  await new Promise<void>((resolve) => {
    mark.value?.unmark({
      done: () => {
        mark.value?.markRegExp(formMarkRegex(currentTerms.value), {
          filter: shouldMarkTextNode,
          done: () => resolve()
        })
      }
    })
  })
  await nextTick()
  centerExcerptsUntilSettled()
}

watch(shortSearchPath, () => {
  nextTick(() => {
    void reapplyHighlights()
  })
})

const toRows = (list: (SearchResult & Result)[]) =>
  list.map((r) => {
    const map = cache.get(getDocId(r.id))
    return {
      ...r,
      text: map?.get(getDocAnchor(r.id)) ?? '',
      relatedLabel: r.related ? pathSegmentText(r.title) : undefined
    }
  })

let excerptBuildToken = 0

function visiblePageDocs(pageOffset: number): string[] {
  const start = (normalCurrentPage.value - 1 + pageOffset) * NORMAL_PAGE_SIZE

  if (start < 0) return []

  const list = filteredResults.value
  const docs: string[] = []
  const seen = new Set<string>()

  for (let i = start; i < start + NORMAL_PAGE_SIZE && i < list.length; i++) {
    const docId = getDocId(String(list[i].id))

    if (!seen.has(docId)) {
      seen.add(docId)
      docs.push(docId)
    }
  }

  return docs
}

async function buildVisibleExcerpts() {
  const token = ++excerptBuildToken

  if (!showDetailedList.value || urlSearchMode.value) return

  let builtAny = false
  let sliceStart = performance.now()

  const refreshRows = async () => {
    const keepSelected = selectedIndex.value
    results.value = toRows(results.value)
    await nextTick()

    if (token !== excerptBuildToken) return false

    decoratePreviews()
    selectedIndex.value = keepSelected
    return true
  }

  const buildAll = async (docIds: string[], progressive = false) => {
    for (const docId of docIds) {
      if (cache.get(docId)) continue

      await buildDocExcerpt(docId)

      if (token !== excerptBuildToken) return false

      builtAny = true

      if (performance.now() - sliceStart > 40) {
        if (progressive && !(await refreshRows())) return false

        await nextFrame()

        if (token !== excerptBuildToken) return false

        sliceStart = performance.now()
      }
    }

    return true
  }

  if (!(await buildAll(visiblePageDocs(0), true))) return

  const rowsStale = pagedResults.value.some((r) => {
    if (r.text) return false

    const map = cache.get(getDocId(String(r.id)))
    return Boolean(map?.get(getDocAnchor(String(r.id))))
  })

  if (builtAny || rowsStale) {
    if (!(await refreshRows())) return

    await reapplyHighlights()

    if (token !== excerptBuildToken) return
  }

  if (excerptPreload.value === 'next') {
    await buildAll(visiblePageDocs(1))
  } else if (excerptPreload.value === 'all') {
    const seen = new Set<string>()
    const docs: string[] = []

    for (const r of results.value) {
      const docId = getDocId(String(r.id))

      if (!seen.has(docId)) {
        seen.add(docId)
        docs.push(docId)
      }
    }

    await buildAll(docs)
  }
}

function buildDocExcerpt(docId: string): Promise<void> {
  if (cache.get(docId)) return Promise.resolve()

  const pending = inFlightExcerpts.get(docId)

  if (pending) return pending

  const job = (async () => {
    const { mod } = await fetchExcerpt(docId)

    if (cache.get(docId)) return

    const comp = (mod as any).default ?? mod

    if (!(comp?.render || comp?.setup)) return

    const map = new Map<string, string>()
    const app = createApp(comp)
    app.config.warnHandler = () => {}
    app.use(FloatingVue)
    installStaticTooltip(app)
    enhanceAppWithTabs(app, { renderAll: true })
    registerGlobalComponents(app)
    app.provide(dataSymbol, wotakuData)
    app.provide(tablePreviewSymbol, true)
    // Pages embed <Feedback>, which calls useRouter() in the excerpt app.
    app.provide(RouterSymbol, router)
    Object.defineProperties(app.config.globalProperties, {
      $frontmatter: {
        get() {
          return wotakuData.frontmatter.value
        }
      },
      $params: {
        get() {
          return wotakuData.page.value.params
        }
      }
    })
    const div = document.createElement('div')

    try {
      const originalCreateElement = document.createElement
      document.createElement = function (
        this: Document,
        ...args: Parameters<Document['createElement']>
      ) {
        const el = originalCreateElement.apply(this, args)

        if (el instanceof HTMLImageElement) {
          el.loading = 'lazy'
          el.decoding = 'async'
        }

        return el
      } as typeof document.createElement

      try {
        app.mount(div)
      } finally {
        document.createElement = originalCreateElement
      }

      const headings = div.querySelectorAll('h1, h2, h3, h4, h5, h6')
      div.querySelectorAll<HTMLElement>('li[data-list-key]').forEach((item) => {
        const listKey = item.dataset.listKey

        if (listKey) item.dataset.previewListKey = listKey

        delete item.dataset.listKey
        delete item.dataset.listParentKey
      })
      div.querySelectorAll('.dt-row-hidden').forEach((row) => {
        row.classList.remove('dt-row-hidden')
      })
      div.querySelectorAll('.dt-more-row, .dt-fade').forEach((el) => {
        el.remove()
      })
      headings.forEach((heading) => {
        const href = heading.querySelector('a')?.getAttribute('href')
        const hashIndex = href?.indexOf('#') ?? -1
        const anchor = hashIndex >= 0 ? href!.slice(hashIndex + 1) : ''

        if (!anchor) return

        const collapsible = heading.closest(
          'details.custom-block'
        ) as HTMLDetailsElement | null

        if (collapsible) {
          collapsible.open = true
          map.set(anchor, collapsible.outerHTML)
          return
        }

        let html = ''
        let node = heading as Element

        while ((node = node.nextElementSibling!) && !/^h[1-6]$/i.test(node.tagName)) {
          html += (node as HTMLElement).outerHTML
        }

        map.set(anchor, html)
      })
    } catch (e) {
      console.error('[search] excerpt render failed for', docId, e)
    } finally {
      try {
        app.unmount()
      } catch {
        /* ignore */
      }
    }

    cache.set(docId, map)
  })()

  inFlightExcerpts.set(docId, job)
  job.finally(() => {
    if (inFlightExcerpts.get(docId) === job) inFlightExcerpts.delete(docId)
  })
  return job
}

async function fetchExcerpt(id: string) {
  const docId = getDocId(id)
  const cached = excerptCache.get(docId)

  if (cached) return { id, mod: cached }

  const file = pathToFile(docId)

  try {
    if (!file) throw new Error(`Cannot find file for id: ${id}`)

    const load = import.meta.env.DEV
      ? pages[docId] || pages[docId.replace(/\/$/, '')] || pages[docId + '/']
      : undefined
    const mod = load ? await load() : await import(/*@vite-ignore*/ file)
    excerptCache.set(docId, mod)
    return { id, mod }
  } catch (e) {
    console.error(e)
    return { id, mod: {} }
  }
}

watch(excerptPreload, () => {
  void buildVisibleExcerpts()
})

watch(results, () => {
  if (
    activePageFilter.value &&
    !pageGroups.value.some((g) => g.key === activePageFilter.value)
  ) {
    activePageFilter.value = null
  }
})

watch(filterText, () => {
  enableNoResults.value = false
})

// Debounced text search
watchDebounced(
  () =>
    [
      searchWorkerReady.value,
      showSearch.value,
      localeIndex.value,
      searchIndexVersion.value,
      searchWorkerConfigKey.value,
      filterText.value,
      showDetailedList.value,
      searchMode.value
    ] as const,
  async (
    [
      ready,
      isOpen,
      localeIndexValue,
      indexVersion,
      configKey,
      filterTextValue,
      showDetailedListValue,
      mode
    ],
    old,
    onCleanup
  ) => {
    if (
      old?.[2] !== localeIndexValue ||
      old?.[3] !== indexVersion ||
      old?.[4] !== configKey
    ) {
      cache.clear()
    }

    let canceled = false
    onCleanup(() => {
      canceled = true
    })
    excerptBuildToken++

    if (!ready || !isOpen) {
      textSearchLoading.value = false
      return
    }

    if (mode === 'url') {
      results.value = []
      currentTerms.value = new Set()
      enableNoResults.value = Boolean(filterTextValue.trim())
      textSearchLoading.value = false
      return
    }

    const searchQuery = filterTextValue.trim()
    textSearchLoading.value = Boolean(searchQuery)

    try {
      await preloadSearchData(localeIndexValue, indexVersion, configKey)

      if (canceled) return
    } catch (error) {
      if (!canceled) {
        console.error('[search] text search index preload failed', error)
        results.value = []
        currentTerms.value = new Set()
        enableNoResults.value = Boolean(searchQuery)
        textSearchLoading.value = false
      }

      return
    }

    if (!searchQuery) {
      results.value = []
      currentTerms.value = new Set()
      enableNoResults.value = false
      textSearchLoading.value = false
      return
    }

    let workerPayload: TextSearchWorkerPayload

    try {
      workerPayload = await postSearchWorker<TextSearchWorkerPayload>({
        type: 'text-search',
        query: searchQuery,
        mode,
        pageOrderEntries: getPageOrderEntries(pageMeta)
      })
    } catch (error) {
      if (!canceled) {
        console.error('[search] text search worker request failed', error)
        results.value = []
        currentTerms.value = new Set()
        enableNoResults.value = true
        textSearchLoading.value = false
      }

      return
    }

    if (canceled) return

    const _result = workerPayload.results
    const terms = new Set(workerPayload.terms)
    currentTerms.value = terms
    enableNoResults.value = true

    if (!_result.length) {
      results.value = []
      textSearchLoading.value = false
      return
    }

    const highlight = () =>
      new Promise<void>((resolve) => {
        if (!terms.size || !mark.value) {
          resolve()
          return
        }

        mark.value.unmark({
          done: () => {
            mark.value?.markRegExp(formMarkRegex(terms), {
              filter: shouldMarkTextNode,
              done: () => resolve()
            })
          }
        })
      })

    normalPage.value = 1
    results.value = toRows(_result)
    await nextTick()

    if (canceled) return

    decoratePreviews()
    await highlight()
    await nextTick()
    await nextFrame()

    if (canceled) return

    if (resultsEl.value) resultsEl.value.scrollTop = 0

    centerExcerptsUntilSettled()

    if (showDetailedListValue) {
      await buildVisibleExcerpts()

      if (canceled) return
    }

    textSearchLoading.value = false
  },
  { debounce: 80, immediate: true }
)

// Excerpt centering
const findTargetLinkInExcerpt = (excerptElement: HTMLElement, linkTitle: string) => {
  const links = excerptElement.querySelectorAll('a')
  const normalizedTitle = linkTitle.trim().toLowerCase()

  for (const link of links) {
    if (link.textContent?.trim().toLowerCase() === normalizedTitle) {
      return link
    }
  }

  return null
}

// For pinned results, only mark text inside the target link so other substring matches are skipped.
const shouldMarkTextNode = (textNode: Text) => {
  const parent = textNode.parentElement

  if (!parent) return true

  const resultEl = parent.closest('.result') as HTMLElement | null
  const excerpt = parent.closest('.excerpt') as HTMLElement | null

  if (!resultEl || !excerpt) return true

  const target = getPreviewTarget(excerpt, resultEl)

  if (resultEl.dataset.tooltip) {
    if (!resultEl.dataset.previewRow && !resultEl.dataset.previewList) return true
    return target ? target.contains(textNode) : false
  }

  const linkTitle = resultEl.dataset.linkTitle

  if (linkTitle) {
    const targetLink = findTargetLinkInExcerpt(target ?? excerpt, linkTitle)

    if (targetLink) return targetLink.contains(textNode)
    return target ? target.contains(textNode) : true
  }

  return target ? target.contains(textNode) : true
}

function findExcerptMark(excerptElement: HTMLElement) {
  const resultEl = excerptElement.closest('.result') as HTMLElement | null
  const target = resultEl ? getPreviewTarget(excerptElement, resultEl) : null

  if (target) {
    const mark = [
      ...target.querySelectorAll<HTMLElement>('mark[data-markjs="true"]')
    ].find((node) => !node.closest('.dt-cell-merged, .dt-col-rowspan'))
    return mark ?? target
  }

  const linkTitle = resultEl?.dataset?.linkTitle

  if (linkTitle) {
    const targetLink = findTargetLinkInExcerpt(excerptElement, linkTitle)
    if (targetLink) {
      const mark = targetLink.querySelector<HTMLElement>('mark[data-markjs="true"]')
      if (mark) return mark
    }
  }

  const marks = [
    ...excerptElement.querySelectorAll<HTMLElement>('mark[data-markjs="true"]')
  ]
  return (
    marks.find((node) => !node.closest('.dt-cell-merged, .dt-col-rowspan')) ??
    marks[0] ??
    null
  )
}

function centerExcerpt(excerptElement: HTMLElement) {
  const markNode = findExcerptMark(excerptElement)

  if (!markNode) return

  const maxScroll = Math.max(0, excerptElement.scrollHeight - excerptElement.clientHeight)

  if (maxScroll <= 0) {
    excerptElement.scrollTop = 0
    return
  }

  const excerptRect = excerptElement.getBoundingClientRect()
  const markRect = markNode.getBoundingClientRect()
  const scale =
    excerptElement.offsetHeight > 0 && excerptRect.height > 0
      ? excerptRect.height / excerptElement.offsetHeight
      : 1
  const markTop = excerptElement.scrollTop + (markRect.top - excerptRect.top) / scale
  const markHeight = markRect.height / scale
  const targetScrollTop = markTop - (excerptElement.clientHeight - markHeight) / 2

  excerptElement.scrollTop = Math.min(maxScroll, Math.max(0, targetScrollTop))
}

function centerExcerpts() {
  const excerpts =
    resultsEl.value?.querySelectorAll<HTMLElement>('.result .excerpt') ?? []

  for (const excerptElement of excerpts) centerExcerpt(excerptElement)
}

let centerFrame = 0
let centerDeadline = 0
let excerptResizeObserver: ResizeObserver | undefined
let resultsMutationObserver: MutationObserver | undefined

function scheduleExcerptCenter() {
  if (centerFrame) return

  centerFrame = requestAnimationFrame(() => {
    centerFrame = 0
    centerExcerpts()

    if (performance.now() < centerDeadline) scheduleExcerptCenter()
  })
}

function observeResultsMutations() {
  if (typeof MutationObserver === 'undefined' || !resultsEl.value) return

  if (!resultsMutationObserver) {
    resultsMutationObserver = new MutationObserver(() => {
      syncExcerptObserver()
      scheduleExcerptCenter()
    })
  }

  resultsMutationObserver.disconnect()
  resultsMutationObserver.observe(resultsEl.value, {
    childList: true,
    subtree: true,
    characterData: true
  })
}

function syncExcerptObserver() {
  observeResultsMutations()

  if (typeof ResizeObserver === 'undefined') return

  if (!excerptResizeObserver) {
    excerptResizeObserver = new ResizeObserver(() => scheduleExcerptCenter())
  }

  excerptResizeObserver.disconnect()

  const excerpts =
    resultsEl.value?.querySelectorAll<HTMLElement>('.result .excerpt') ?? []

  for (const excerptElement of excerpts) {
    excerptResizeObserver.observe(excerptElement)
    const content = excerptElement.querySelector<HTMLElement>('.wotaku-doc')
    if (content) excerptResizeObserver.observe(content)
  }
}

function centerExcerptsUntilSettled(duration = searchAnimationsEnabled.value ? 450 : 0) {
  centerDeadline = Math.max(centerDeadline, performance.now() + duration)
  syncExcerptObserver()
  scheduleExcerptCenter()

  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (resultsEl.value) scheduleExcerptCenter()
    })
  }
}

onBeforeUnmount(() => {
  if (centerFrame) cancelAnimationFrame(centerFrame)
  excerptResizeObserver?.disconnect()
  resultsMutationObserver?.disconnect()
})

// Search input
const disableReset = computed(() => filterText.value?.length <= 0)

function focusSearchInput(select = true) {
  searchInput.value?.focus()

  if (select) searchInput.value?.select()
}

function onOpenAutoFocus(event: Event) {
  if (!isMobile.value) return

  event.preventDefault()
  nextTick(() => focusSearchInput())
}

function onMobileEscape(event: KeyboardEvent) {
  if (!isMobile.value || !showSettingsPopup.value) return

  event.preventDefault()
  showSettingsPopup.value = false
}

onMounted(() => {
  focusSearchInput()
})

function onSearchBarClick(event: PointerEvent) {
  if (event.pointerType === 'mouse') focusSearchInput()
}

// Keyboard navigation
const selectedIndex = ref(-1)
const disableMouseOver = ref(true)

const activeResultsLength = computed(() =>
  urlSearchMode.value ? filteredUrlResults.value.length : pagedResults.value.length
)

watch(pagedResults, (r) => {
  if (!urlSearchMode.value) {
    selectedIndex.value = r.length ? 0 : -1
    scrollToSelectedResult()
  }
})

watch(filteredUrlResults, (r) => {
  if (urlSearchMode.value) {
    selectedIndex.value = r.length ? 0 : -1
    scrollToSelectedResult()
  }
})

watch([pagedResults, filteredUrlResults, faviconsEnabled], () => {
  if (!faviconsEnabled.value) return

  nextTick(() => {
    if (resultsEl.value) applyFavicons(resultsEl.value)
  })
})

function scrollToSelectedResult() {
  nextTick(() => {
    const selectedEl = document.querySelector('.result.selected')
    selectedEl?.scrollIntoView({ block: 'nearest' })
  })
}

function goToSearchPageDelta(delta: number) {
  if (urlSearchMode.value) {
    const target = urlCurrentPage.value + delta

    if (target < 1 || target > urlTotalPages.value) return false

    goToUrlPage(target)
    return true
  }

  const target = normalCurrentPage.value + delta

  if (target < 1 || target > normalTotalPages.value) return false

  goToNormalPage(target)
  return true
}

function cyclePageTab(delta: number) {
  if (urlSearchMode.value) {
    if (urlPageGroups.value.length <= 1) return false

    const keys = [null, ...urlPageGroups.value.map((group) => group.key)]
    const current = keys.indexOf(urlActivePageFilter.value)
    const next = (current + delta + keys.length) % keys.length
    setUrlPageFilter(keys[next])
    ribbonRef.value?.scrollActivePagePillIntoView(delta)
    return true
  }

  if (pageGroups.value.length <= 1) return false

  const keys = [null, ...pageGroups.value.map((group) => group.key)]
  const current = keys.indexOf(activePageFilter.value)
  const next = (current + delta + keys.length) % keys.length
  setPageFilter(keys[next])
  ribbonRef.value?.scrollActivePagePillIntoView(delta)
  return true
}

onKeyStroke('ArrowUp', (event) => {
  event.preventDefault()
  selectedIndex.value--

  if (selectedIndex.value < 0) {
    selectedIndex.value = activeResultsLength.value - 1
  }

  disableMouseOver.value = true
  scrollToSelectedResult()
})

onKeyStroke('ArrowDown', (event) => {
  event.preventDefault()
  selectedIndex.value++

  if (selectedIndex.value >= activeResultsLength.value + 1) {
    selectedIndex.value = 0
  }

  disableMouseOver.value = true
  scrollToSelectedResult()
})

onKeyStroke('ArrowLeft', (event) => {
  if (!goToSearchPageDelta(-1)) return

  event.preventDefault()
  disableMouseOver.value = true
})

onKeyStroke('ArrowRight', (event) => {
  if (!goToSearchPageDelta(1)) return

  event.preventDefault()
  disableMouseOver.value = true
})

onKeyStroke('Tab', (event) => {
  if (!showSearch.value) return

  if (!cyclePageTab(event.shiftKey ? -1 : 1)) return

  event.preventDefault()
  disableMouseOver.value = true
})

const router = useRouter()

function navigateToUrlResult(item: UrlResult) {
  saveToHistory(
    filterText.value,
    searchMode.value,
    getHistoryPath(getUrlResultPath(item)),
    buildResultHref(
      item.pageId,
      item.tabs,
      item.anchor,
      item.tables,
      item.row,
      item.list
    ),
    item.linkText
  )
  window.dispatchEvent(
    new CustomEvent('search-nav', {
      detail: {
        query: filterText.value,
        resultText: item.linkText,
        anchor: item.anchor
      }
    })
  )
  router.go(
    buildResultHref(item.pageId, item.tabs, item.anchor, item.tables, item.row, item.list)
  )
  showSearch.value = false
}

onKeyStroke('Enter', (e) => {
  if (e.isComposing) return

  if (e.target instanceof HTMLButtonElement && e.target.type !== 'submit') {
    return
  }

  const index = selectedIndex.value - 1

  if (index === -1) {
    // @ts-ignore
    window.toggleAI({ value: filterText.value })
    showSearch.value = false
    return
  }

  if (urlSearchMode.value) {
    const selectedUrl = filteredUrlResults.value[index]

    if (selectedUrl) navigateToUrlResult(selectedUrl)

    return
  }

  const selectedPackage = pagedResults.value[index]

  if (e.target instanceof HTMLInputElement && !selectedPackage) {
    e.preventDefault()
    return
  }

  if (selectedPackage) {
    saveToHistory(
      filterText.value,
      searchMode.value,
      getHistoryPath(getResultPath(selectedPackage)),
      getSearchResultHref(selectedPackage),
      selectedPackage.title
    )
    window.dispatchEvent(
      new CustomEvent('search-nav', {
        detail: {
          query: filterText.value,
          resultText: selectedPackage.title,
          anchor: getDocAnchor(String(selectedPackage.id))
        }
      })
    )
    router.go(getSearchResultHref(selectedPackage))
    showSearch.value = false
  }
})

function onResultClick(item: SearchResult & Result) {
  saveToHistory(
    filterText.value,
    searchMode.value,
    getHistoryPath(getResultPath(item)),
    getSearchResultHref(item),
    item.title
  )
  window.dispatchEvent(
    new CustomEvent('search-nav', {
      detail: {
        query: filterText.value,
        resultText: item.title,
        anchor: getDocAnchor(String(item.id))
      }
    })
  )
  showSearch.value = false
}

onKeyStroke('Escape', (event) => {
  if (isMobile.value) {
    if (showSettingsPopup.value) {
      event.preventDefault()
      showSettingsPopup.value = false
    }

    // Let the drawer handle dismissing the sheet itself.
    return
  }

  if (showSettingsPopup.value) {
    showSettingsPopup.value = false
    return
  }

  showSearch.value = false
})

// Translations
const defaultTranslations: { modal: ModalTranslations } = {
  modal: {
    displayDetails: 'Display detailed list',
    exactMatchTitle: 'Exact search',
    resetButtonTitle: 'Reset search',
    backButtonTitle: 'Close search',
    noResultsText: 'No results for',
    footer: {
      selectText: 'select',
      selectKeyAriaLabel: 'enter',
      navigateText: 'navigate',
      navigateUpKeyAriaLabel: 'up arrow',
      navigateDownKeyAriaLabel: 'down arrow',
      switchTabsText: 'switch tabs',
      switchTabsKeyAriaLabel: 'shift tab and tab',
      switchPagesText: 'switch pages',
      switchPagesKeyAriaLabel: 'left and right arrow',
      closeText: 'close',
      closeKeyAriaLabel: 'escape'
    }
  }
}

const translate = createSearchTranslate(defaultTranslations)

// Wait until hydration before opening search from the URL.
onMounted(() => {
  watch(
    [
      () => router.route.path,
      () => new URLSearchParams(router.route.query).get('q')?.trim()
    ],
    ([, query]) => {
      if (!query) return

      filterText.value = query
      showSearch.value = true
    },
    { immediate: true }
  )
})

// Back
useEventListener('popstate', (event) => {
  event.preventDefault()
  showSearch.value = false
})

// Lock body
const isLocked = useScrollLock(inBrowser ? document.body : null)

watch(
  () => showSearch.value,
  (val) => {
    if (!val) {
      showSettingsPopup.value = false
      if (!isMobile.value) deactivate()

      isLocked.value = false
      return
    }

    // The drawer owns focus trapping and body scroll locking on phones.
    if (isMobile.value) return

    nextTick(() => {
      if (!showSearch.value) return

      isLocked.value = true
      nextTick().then(() => {
        if (showSearch.value) activate()
      })
    })
  },
  { immediate: true }
)

function resetSearch() {
  filterText.value = ''
  nextTick().then(() => focusSearchInput(false))
}

function onMouseMove(e: MouseEvent) {
  if (!disableMouseOver.value) return

  const el = (e.target as HTMLElement)?.closest<HTMLAnchorElement>('.result')
  const index = Number.parseInt(el?.dataset.index ?? '')

  if (index >= 0 && index !== selectedIndex.value) selectedIndex.value = index

  disableMouseOver.value = false
}
</script>

<template>
  <Teleport to="body">
    <div
      ref="el"
      :role="showSearch ? 'dialog' : undefined"
      :aria-modal="showSearch ? true : undefined"
      :aria-label="buttonText"
      :aria-hidden="!showSearch"
      :inert="!showSearch"
      class="WotakuLocalSearchBox"
      :class="{ 'pointer-events-none': !showSearch }"
    >
      <SearchFrame
        :open="showSearch"
        :mobile="isMobile"
        :title="buttonText"
        :search-motion-div="searchMotionDiv"
        :backdrop-motion="backdropMotion"
        :shell-motion="shellMotion"
        @update:open="showSearch = $event"
        @open-auto-focus="onOpenAutoFocus"
        @escape-key-down="onMobileEscape"
      >
        <template #title-extra>
          <div v-if="isMobile" class="search-title-actions">
            <button
              ref="mobileSettingsButtonRef"
              type="button"
              class="search-header-btn"
              :class="{ 'is-active': showSettingsPopup }"
              title="Search settings"
              aria-label="Search settings"
              :aria-expanded="showSettingsPopup"
              aria-controls="search-settings-popup"
              @pointerdown.stop
              @click.stop="showSettingsPopup = !showSettingsPopup"
            >
              <span class="i-hugeicons:cog" aria-hidden="true" />
            </button>

            <SearchSettings
              v-if="showSearch"
              v-model:show-settings-popup="showSettingsPopup"
              :settings-button-ref="mobileSettingsButtonRef"
              mobile
            />
          </div>
        </template>

        <div class="search-body" :class="{ 'search-body--mobile': isMobile }">
          <!-- Search Bar -->
          <SearchBar
            ref="searchBarRef"
            :filter-text="filterText"
            :search-loading="searchLoading"
            :show-settings-popup="showSettingsPopup"
            :button-text="buttonText"
            :disable-reset="disableReset"
            :hide-settings="isMobile"
            :search-motion-form="searchMotionForm"
            :form-motion="formMotion"
            :translate="translate"
            @update:filter-text="filterText = $event"
            @reset-search="resetSearch"
            @search-bar-click="onSearchBarClick"
            @toggle-settings="showSettingsPopup = !showSettingsPopup"
          />

          <!-- Search Settings popup (desktop) -->
          <SearchSettings
            v-if="showSearch && !isMobile"
            v-model:show-settings-popup="showSettingsPopup"
            :settings-button-ref="settingsButtonRef"
            :portal-target="el"
          />

          <!-- Page Ribbon -->
          <AnimatePresence>
            <SearchRibbon
              ref="ribbonRef"
              :ribbon-style="ribbonStyle"
              :search-motion-div="searchMotionDiv"
              :ribbon-motion="ribbonMotion"
              :search-animations-enabled="searchAnimationsEnabled"
              :url-search-mode="urlSearchMode"
              :url-page-groups="urlPageGroups"
              :url-active-page-filter="urlActivePageFilter"
              :url-matches-length="urlMatches.length"
              :page-groups="pageGroups"
              :active-page-filter="activePageFilter"
              :results-length="results.length"
              @select-url-page="setUrlPageFilter"
              @select-page="setPageFilter"
            />
          </AnimatePresence>

          <ul
            ref="resultsEl"
            :id="results?.length ? 'localsearch-list' : undefined"
            :role="results?.length ? 'listbox' : undefined"
            :aria-labelledby="results?.length ? 'localsearch-label' : undefined"
            class="results"
            @mousemove="onMouseMove"
          >
            <!-- Empty state -->
            <AnimatePresence>
              <SearchEmptyState
                v-if="
                  !showHistory &&
                  (urlSearchMode
                    ? !filterText || !urlMatches.length
                    : !filterText || !filteredResults.length)
                "
                :filter-text="filterText"
                :search-motion-div="searchMotionDiv"
                :empty-state-motion="emptyStateMotion"
              />
            </AnimatePresence>

            <!-- Search history -->
            <AnimatePresence>
              <SearchHistory
                :search-motion-div="searchMotionDiv"
                :empty-state-motion="emptyStateMotion"
                :filter-text="filterText"
                @apply-history="applyHistory"
                @remove-from-history="removeFromHistory"
              />
            </AnimatePresence>

            <!-- URL search results -->
            <template v-if="urlSearchMode">
              <AnimatePresence>
                <component
                  :is="searchMotionLi"
                  v-for="(item, index) in filteredUrlResults"
                  :key="
                    'url-' +
                    urlCurrentPage +
                    '-' +
                    item.pageId +
                    '-' +
                    item.anchor +
                    '-' +
                    index
                  "
                  class="result-layout"
                  :id="'localsearch-item-' + (index + 1)"
                  :aria-selected="selectedIndex === index + 1 ? 'true' : 'false'"
                  role="option"
                  v-bind="resultMotion(index)"
                >
                  <div
                    class="result url-result-card"
                    :class="{
                      selected: selectedIndex === index + 1
                    }"
                    :aria-label="getPathLabel(getUrlResultPath(item))"
                    role="button"
                    @mouseenter="!disableMouseOver && (selectedIndex = index + 1)"
                    @focusin="selectedIndex = index + 1"
                    @click="navigateToUrlResult(item)"
                    :data-index="index + 1"
                  >
                    <div class="url-result-body">
                      <div class="url-path">
                        <span
                          v-if="item.anchor || item.titles.length > 0"
                          class="i-hugeicons:hash url-path-icon"
                          aria-hidden="true"
                        />
                        <span
                          v-else
                          class="i-hugeicons:file-empty-02 url-path-icon"
                          aria-hidden="true"
                        />
                        <SearchPath
                          :segments="getUrlResultPath(item)"
                          :last-icons="getUrlResultPathIcons(item)"
                        />
                      </div>
                      <a
                        :href="item.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="url-link"
                        :title="item.href"
                        @click.stop
                        v-html="item.highlighted"
                      />
                    </div>
                  </div>
                </component>
              </AnimatePresence>
            </template>

            <!-- Normal search results -->
            <template v-else>
              <AnimatePresence>
                <component
                  :is="searchMotionLi"
                  v-for="(p, index) in pagedResults"
                  :key="
                    'normal-' +
                    normalCurrentPage +
                    '-' +
                    p.id +
                    (p._linkIndex != null ? '-' + p._linkIndex : '')
                  "
                  class="result-layout"
                  :id="'localsearch-item-' + (index + 1)"
                  :aria-selected="selectedIndex === index + 1 ? 'true' : 'false'"
                  role="option"
                  v-bind="resultMotion(index)"
                >
                  <a
                    :href="getSearchResultHref(p)"
                    class="result"
                    :class="{
                      selected: selectedIndex === index + 1
                    }"
                    :aria-label="getPathLabel(getResultPath(p))"
                    @mouseenter="!disableMouseOver && (selectedIndex = index + 1)"
                    @focusin="selectedIndex = index + 1"
                    @click="onResultClick(p)"
                    :data-index="index + 1"
                    :data-link-title="p._linkIndex != null ? p.title : undefined"
                    :data-preview-row="p.row ?? undefined"
                    :data-preview-list="p.list ?? undefined"
                    :data-related="p.related ?? undefined"
                    :data-related-label="p.relatedLabel"
                    :data-tooltip="p.tooltip ?? undefined"
                    :data-tooltip-label="p.tooltipLabel"
                    :data-tooltip-text="p.tooltipText"
                  >
                    <div>
                      <div class="titles">
                        <span
                          v-if="getDocAnchor(p.id) || p.titles.length > 0"
                          class="i-hugeicons:hash url-path-icon"
                          aria-hidden="true"
                        />
                        <span
                          v-else
                          class="i-hugeicons:file-empty-02 url-path-icon"
                          aria-hidden="true"
                        />
                        <SearchPath
                          :segments="getResultPath(p)"
                          :last-icons="getResultPathIcons(p)"
                        />
                      </div>
                      <div
                        v-if="showDetailedList && hasExcerptPreview(p.text)"
                        class="excerpt-wrapper"
                      >
                        <component
                          :is="searchMotionDiv"
                          class="excerpt"
                          inert
                          v-bind="excerptMotion"
                        >
                          <div class="wotaku-doc" v-html="p.text" />
                        </component>
                        <div class="excerpt-gradient-bottom" />
                        <div class="excerpt-gradient-top" />
                      </div>
                    </div>
                  </a>
                </component>
              </AnimatePresence>
            </template>
          </ul>

          <!-- Pagination -->
          <SearchPagination
            :url-search-mode="urlSearchMode"
            :url-total-pages="urlTotalPages"
            :url-current-page="urlCurrentPage"
            :url-page-list="urlPageList"
            :normal-total-pages="normalTotalPages"
            :normal-current-page="normalCurrentPage"
            :normal-page-list="normalPageList"
            @go-to-url-page="goToUrlPage"
            @go-to-normal-page="goToNormalPage"
          />

          <!-- Keyboard Shortcuts -->
          <SearchKeyboardShortcuts
            v-if="showKeyboardShortcuts"
            :search-motion-div="searchMotionDiv"
            :footer-motion="footerMotion"
            :translate="translate"
          />
        </div>
      </SearchFrame>
    </div>
  </Teleport>
</template>

<style>
.WotakuLocalSearchBox {
  position: fixed;
  z-index: 100;
  inset: 0;
  display: flex;
  align-items: flex-start;
}

@media (max-width: 959px) {
  .WotakuLocalSearchBox {
    align-items: stretch;
  }
}

.search-title-actions {
  position: relative;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.search-header-btn {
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

.search-header-btn span {
  font-size: 15px;
}

.search-header-btn:hover,
.search-header-btn.is-active {
  color: var(--wotaku-c-text-1);
  opacity: 1;
  background: transparent;
}

.search-header-btn:active {
  transform: scale(0.94);
}

html.effects-disabled .search-header-btn {
  transition: none;
}

html.effects-disabled .search-header-btn:active {
  transform: none;
}

/* Desktop keeps the shell's flex layout; on phones the sheet body is the flex parent. */
.search-body {
  display: contents;
}

.search-sheet-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  padding: 0;
}

.search-sheet-body > * {
  flex: 1 1 auto;
  min-height: 0;
}

@media (max-width: 959px) {
  .search-body--mobile {
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex: 1 1 auto;
    min-height: 0;
    padding: 12px 12px 8px;
  }
}

.backdrop {
  position: absolute;
  inset: 0;
  background: var(--wotaku-backdrop-bg-color);
}

.shell {
  position: relative;
  box-sizing: border-box;
  padding: 12px 12px 8px;
  margin: 64px auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: var(--wotaku-local-search-bg);
  width: min(100vw - 60px, 700px);
  height: 100%;
  max-height: min(100vh - 128px, 680px);
  border-radius: 6px;
}

@media (max-width: 959px) {
  .shell {
    margin: 0;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    max-height: none;
    border-radius: 0;
    overflow: hidden;
    gap: 8px;
  }
}

.results {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 auto;
  min-height: 0 !important;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.result-layout {
  will-change: transform, opacity, height;
}

.result {
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 4px;
  transition: none;
  line-height: 1rem;
  border: solid 2px var(--wotaku-local-search-result-border);
  outline: none;
}

.result > div {
  margin: 12px;
  width: 100%;
  overflow: hidden;
}

@media (max-width: 959px) {
  .result > div {
    margin: 8px;
  }
}

.result.selected {
  --wotaku-local-search-result-bg: var(--wotaku-local-search-result-selected-bg);
  border-color: var(--wotaku-local-search-result-selected-border);
}

.titles {
  display: flex;
  flex-wrap: nowrap;
  gap: 4px;
  min-width: 0;
  position: relative;
  z-index: 1001;
  padding: 2px 0;
  align-items: center;
}

.title {
  display: flex;
  align-items: center;
  gap: 4px;
}

.title.main {
  font-weight: 500;
}

.title .url-path-icon {
  flex: none;
  width: 18px;
  height: 18px;
  min-width: 18px;
  min-height: 18px;
  opacity: 0.5;
}

.titles > .url-path-icon {
  flex: none;
  align-self: center;
  width: 18px;
  height: 18px;
  min-width: 18px;
  min-height: 18px;
}

.titles mark,
.excerpt mark {
  background-color: var(--wotaku-local-search-highlight-bg);
  color: var(--wotaku-local-search-highlight-text);
  border-radius: 2px;
  padding: 0 2px;
}

.url-highlight {
  background-color: var(--wotaku-local-search-highlight-bg);
  color: var(--wotaku-local-search-highlight-text);
  border-radius: 2px;
  padding: 0 2px;
  font-style: normal;
}

.excerpt-wrapper {
  position: relative;
}

.excerpt {
  opacity: 50%;
  pointer-events: none;
  height: 84px;
  max-height: 84px;
  overflow: hidden;
  position: relative;
  margin-top: 4px;
  contain: layout paint;
}

.result.selected .excerpt {
  opacity: 1;
}

.excerpt * {
  font-size: 0.8rem !important;
  line-height: 130% !important;
}

.excerpt .wotaku-code-group .tabs {
  display: none;
}

.excerpt .wotaku-code-group div[class*='language-'] {
  border-radius: 8px !important;
}

.excerpt .dt-shell {
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  margin: 6px 0 !important;
  box-sizing: border-box;
  timeline-scope: normal;
}

.excerpt .dt-shell .dt-viewport {
  overflow: visible;
}

.excerpt .dt-shell .dt-scroll {
  margin-top: 0;
  overflow: visible;
  container-type: normal;
  scroll-timeline: none;
}

.excerpt .dt-shell .dt-table {
  width: 100% !important;
  min-width: 0 !important;
  table-layout: auto !important;
}

.excerpt .dt-shell .dt-table .dt-col-rowspan {
  width: auto !important;
  white-space: normal !important;
}

.excerpt .dt-shell .dt-table th,
.excerpt .dt-shell .dt-table td {
  padding: 6px 8px;
  overflow-wrap: anywhere;
  word-break: break-word;
  white-space: normal !important;
}

.excerpt .dt-shell .dt-sticky-head,
.excerpt .dt-shell .dt-fade,
.excerpt .dt-shell .dt-more-row {
  display: none !important;
}

.excerpt > .wotaku-doc > *:first-child {
  margin-top: 6px !important;
}

.excerpt .related-preview-tag {
  margin-left: 4px;
  color: var(--wotaku-c-text-2);
  font-weight: 400;
}

.excerpt .dt-table .dt-row.tooltip-preview-row,
.excerpt .dt-table .dt-row.preview-target {
  background-color: var(--dt-linked-bg) !important;
}

.excerpt .dt-row.tooltip-preview-row > td:first-child,
.excerpt .dt-row.preview-target > td:first-child {
  box-shadow: inset 3px 0 0 var(--wotaku-c-brand-1);
}

.excerpt li.tooltip-preview-row,
.excerpt li.preview-target {
  /* Accent line replaces the marker. */
  list-style: none;
  isolation: isolate;
}

.excerpt li.tooltip-preview-row::after,
.excerpt li.preview-target::after {
  content: '';
  position: absolute;
  z-index: -1;
  top: 0;
  right: 0;
  bottom: 0;
  left: var(--list-accent-left);
  border-radius: 0 6px 6px 0;
  background-color: color-mix(in srgb, var(--list-linked-accent) 15%, var(--wotaku-c-bg));
  pointer-events: none;
}

.excerpt li.tooltip-preview-row::before,
.excerpt li.preview-target::before {
  content: '';
  position: absolute;
  top: 2px;
  right: auto;
  bottom: 2px;
  left: var(--list-accent-left);
  width: var(--list-accent-width);
  height: auto;
  border-radius: 999px;
  background: var(--list-linked-accent);
  pointer-events: none;
}

.excerpt .tooltip-preview-tag {
  display: inline-block;
  max-width: 100%;
  margin-left: 6px;
  padding: 0 6px;
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 999px;
  background: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-text-2);
  font-size: 0.72rem !important;
  line-height: 1.35 !important;
  overflow-wrap: anywhere;
  vertical-align: middle;
}

.excerpt-gradient-bottom {
  position: absolute;
  bottom: -1px;
  left: 0;
  width: 100%;
  height: 8px;
  background: linear-gradient(transparent, var(--wotaku-local-search-result-bg));
  z-index: 1000;
}

.excerpt-gradient-top {
  position: absolute;
  top: -1px;
  left: 0;
  width: 100%;
  height: 8px;
  background: linear-gradient(var(--wotaku-local-search-result-bg), transparent);
  z-index: 1000;
}

.result.selected .titles {
  color: var(--wotaku-c-brand-1) !important;
}

.result.selected .url-link {
  color: var(--wotaku-c-brand-1);
}

svg {
  flex: none;
}

.url-result-card {
  cursor: pointer;
}

.url-result-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.url-path {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 4px;
  min-width: 0;
  color: var(--wotaku-c-text-3);
  font-size: 0.78rem;
  line-height: 1.2;
}

.url-path > .url-path-icon,
.url-path-segment .url-path-icon {
  flex-shrink: 0;
  width: 1em;
  height: 1em;
  min-width: 0;
  min-height: 0;
  margin-top: -1px;
  opacity: 0.55;
}

.url-path > .url-path-icon {
  margin-top: -2px;
}

.url-path-segment {
  display: flex;
  align-items: center;
  min-width: 0;
}

.url-path-current {
  display: inline-flex;
  align-items: center;
  color: var(--wotaku-c-text-2);
}

.url-link {
  align-self: flex-start;
  min-width: 0;
  max-width: 100%;
  color: var(--wotaku-c-text-1);
  font-size: 0.95rem;
  font-weight: 500;
  line-height: 1.35;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.url-link:hover {
  color: var(--wotaku-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
