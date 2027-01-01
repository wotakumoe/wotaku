<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useEventListener, useStorage } from '@vueuse/core'
import { useData, useRoute, useRouter } from '@/theme/shared/client'
import WotakuSidebarGroup from '../sidebar/WotakuSidebarGroup.vue'
import { getSidebarGroups } from '../../shared/base/sidebar'
import DefaultTheme from '@/theme/shared/base-theme'
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { sidebar } from '../../../shared/constants'
import NavActions from '../nav/NavActions.vue'
import NotFoundComponent from '../not-found/NotFound.vue'
import SidebarCard from '../sidebar/SidebarCard.vue'
import SiteFooter from './SiteFooter.vue'
import CopyToast from '../CopyToast.vue'
import UpdateToast from '../UpdateToast.vue'
import { useLayout } from '../../composables/base/layout'
import { useEffects } from '../../composables/use-effects'
import { useCompactBar } from '../../composables/use-compact-bar'
import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import { useCompactTable } from '../../composables/use-compact-table'
import { useTableStriped } from '../../composables/use-table-striped'
import {
  applyFavicons,
  removeFavicons,
  useFavicons
} from '../../composables/use-favicons'
import { accentBgStrengthPreview } from '../../shared/accent-preview'
import { accentPalettes } from '../../shared/accent-palettes'
import {
  AccentBgStorageKey,
  AccentBgStrengthStorageKey,
  AccentColorStorageKey
} from '../../shared/constants'
import { searchResultHighlightMode } from '../../shared/search-state'
import { writeClipboard } from '../../shared/clipboard'
import {
  COLLAPSIBLE_QUERY_PARAM,
  TAB_QUERY_PARAM,
  LIST_ITEM_QUERY_PARAM,
  TABLE_MORE_QUERY_PARAM,
  TABLE_ROW_QUERY_PARAM,
  buildCurrentUrl,
  parseAnchorList
} from '../../shared/url-state'
import {
  TABLE_URL_UPDATE_EVENT,
  expandTableSections,
  selectedTableRowKey,
  setRequestedTableMoreAnchors,
  setSelectedTableRowKey,
  type TableUrlUpdateDetail
} from '../../shared/table-nav'
import { selectedListItemKey, setSelectedListItemKey } from '../../shared/list-nav'

const route = useRoute()
const router = useRouter()
const { frontmatter, isDark, site, theme } = useData()
const { sidebar: routeSidebar } = useLayout()
const { island } = useMobileNavigation()
const { Layout } = DefaultTheme

// Home sidebar menu
const isHome = computed(() => frontmatter.value.layout === 'home')
const homeSidebarOpen = ref(false)
const sidebarRef = ref<HTMLElement | null>(null)
const homeSidebarGroups = getSidebarGroups(sidebar as any)
const logoSrc = computed(() =>
  typeof theme.value.logo === 'string' ? theme.value.logo : theme.value.logo?.src
)

watch(
  () => route.path,
  () => {
    homeSidebarOpen.value = false
  }
)

let searchNavigated = false
let searchQuery = ''
let searchResultText = ''
let lastTableStatePath = ''

if (!import.meta.env.SSR) {
  useEventListener(window, 'search-nav', (event) => {
    searchNavigated = true
    searchQuery =
      event instanceof CustomEvent && typeof event.detail?.query === 'string'
        ? event.detail.query
        : ''
    searchResultText =
      event instanceof CustomEvent && typeof event.detail?.resultText === 'string'
        ? event.detail.resultText
        : ''

    const anchor =
      event instanceof CustomEvent && typeof event.detail?.anchor === 'string'
        ? event.detail.anchor
        : ''

    const syncSearchTablePath = async () => {
      await nextTick()
      await nextFrame()

      const tablePath = getOpenTableMorePath()

      if (tablePath.length) {
        updateLocationUrl(buildCurrentUrl({ more: tablePath }, window.location), true)
      }
    }

    if (anchor && anchor === window.location.hash.slice(1)) {
      const target = getTargetByHash(anchor)

      if (target) {
        void nextTick(async () => {
          if (searchNavigated) {
            scanSectionForTerms(
              target,
              getSearchTerms(searchQuery),
              () => {},
              expandTableMoreEl
            )
            highlightSearchResult(target)
            await syncSearchTablePath()
            resetSearchNavigation()
          }
        })
      }
    }

    let attempts = 0
    const retryHighlight = async () => {
      if (!searchNavigated) return

      attempts++
      const currentHash = window.location.hash.slice(1)

      if (!currentHash) {
        if (attempts < 5) {
          requestAnimationFrame(() => void retryHighlight())
          return
        }

        expandTablesForTerms(getSearchTerms(searchQuery))
        const docRoot = document.querySelector<HTMLElement>('.WotakuDoc .wotaku-doc')

        if (docRoot) highlightSearchResult(docRoot)

        await syncSearchTablePath()
        resetSearchNavigation()
        return
      }

      const target = getTargetByHash(currentHash)

      if (target) {
        scanSectionForTerms(
          target,
          getSearchTerms(searchQuery),
          () => {},
          expandTableMoreEl
        )
        highlightSearchResult(target)
        await syncSearchTablePath()
        resetSearchNavigation()
      } else if (attempts < 15) {
        requestAnimationFrame(() => void retryHighlight())
      }
    }
    requestAnimationFrame(() => void retryHighlight())
  })
}

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

const getSearchTerms = (query: string) =>
  query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean)

const getSearchResultText = (value: string) => {
  const el = document.createElement('div')
  el.innerHTML = value
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim()
}

const removeSearchResultHighlights = () => {
  document
    .querySelectorAll<HTMLElement>('.search-result-highlight')
    .forEach((highlight) => highlight.replaceWith(...highlight.childNodes))
}

let highlightTerm = ''
let highlightTabPath: string[] | null = null

const isHighlightEnabled = () => {
  const mode = searchResultHighlightMode.value
  return mode !== 'off' && mode !== false
}

const isWordChar = (ch: string | undefined) =>
  ch !== undefined && /[\p{L}\p{N}_]/u.test(ch)

const getPanelTabPath = (panel: HTMLElement): string[] => {
  const path: string[] = []
  let current: HTMLElement | null = panel

  while (current?.dataset.tabAnchor) {
    path.unshift(current.dataset.tabAnchor)
    const tabsGroup = current.closest<HTMLElement>('.plugin-tabs')
    current =
      tabsGroup?.parentElement?.closest<HTMLElement>(
        '.plugin-tabs--content[data-tab-anchor]'
      ) ?? null
  }

  return path
}

const applyHighlightWithin = (root: HTMLElement, term: string) => {
  const mode = searchResultHighlightMode.value
  const termLower = term.toLocaleLowerCase()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement

      if (!parent || parent.closest('.search-result-highlight, script, style')) {
        return NodeFilter.FILTER_REJECT
      }

      return NodeFilter.FILTER_ACCEPT
    }
  })

  let node: Text | null

  while ((node = walker.nextNode() as Text | null)) {
    const dataLower = node.data.toLocaleLowerCase()
    let searchFrom = 0

    while (true) {
      const index = dataLower.indexOf(termLower, searchFrom)

      if (index < 0) break

      // Reject partial-word matches, e.g. "AnimeX" inside "AnimeXin" —
      // only accept the term at an actual word boundary on both sides.
      if (
        isWordChar(node.data[index - 1]) ||
        isWordChar(node.data[index + term.length])
      ) {
        searchFrom = index + 1
        continue
      }

      const highlight = document.createElement('span')
      highlight.className = 'search-result-highlight'

      if (mode === 'solid') {
        highlight.classList.add('search-result-highlight--solid')
      }

      const before = node.data.slice(0, index)
      const match = node.data.slice(index, index + term.length)
      const after = node.data.slice(index + term.length)
      const fragment = document.createDocumentFragment()

      if (before) fragment.append(before)

      highlight.textContent = match
      fragment.append(highlight)

      if (after) fragment.append(after)

      node.replaceWith(fragment)
      return true
    }
  }

  return false
}

const highlightSearchResult = (target?: HTMLElement) => {
  removeSearchResultHighlights()
  highlightTerm = ''
  highlightTabPath = null

  if (!isHighlightEnabled()) return

  const term = getSearchResultText(searchResultText)

  if (!target || !term) return

  const panel = target.closest<HTMLElement>('.plugin-tabs--content[data-tab-anchor]')
  highlightTabPath = panel ? getPanelTabPath(panel) : null
  highlightTerm = term

  if (!applyHighlightWithin(target, term)) {
    const docRoot = document.querySelector<HTMLElement>('.WotakuDoc .wotaku-doc')

    if (docRoot) {
      applyHighlightWithin(docRoot, term)
    }
  }
}

const reapplyHighlightIfNeeded = (panel: HTMLElement) => {
  if (!highlightTerm || !highlightTabPath || !isHighlightEnabled()) return

  const panelPath = getPanelTabPath(panel)
  const isSamePanel =
    panelPath.length === highlightTabPath.length &&
    panelPath.every((anchor, i) => anchor === highlightTabPath![i])

  if (!isSamePanel) return

  if (panel.querySelector('.search-result-highlight')) return

  applyHighlightWithin(panel, highlightTerm)
}

const getPageContentRoot = () =>
  document.querySelector<HTMLElement>('.WotakuDoc .wotaku-doc')

const getTargetByHash = (hash: string) => {
  const ids = [hash]

  try {
    const decoded = decodeURIComponent(hash)

    if (decoded !== hash) ids.unshift(decoded)
  } catch {
    /* keep the raw hash */
  }

  for (const id of ids) {
    const target = document.getElementById(id)

    if (target && !target.closest('.excerpt')) return target
  }
}

const getScrollTargetForAnchor = (target: HTMLElement) => {
  if (target.classList.contains('tab-search-heading')) {
    return target.closest<HTMLElement>('.plugin-tabs') ?? target
  }

  return target
}

const getRequestedAnchorPath = (param: string) =>
  parseAnchorList(new URLSearchParams(window.location.search).get(param))

const getRequestedTabPath = () => getRequestedAnchorPath(TAB_QUERY_PARAM)
const getRequestedCollapsiblePath = () => getRequestedAnchorPath(COLLAPSIBLE_QUERY_PARAM)
const getRequestedTableMorePath = () => getRequestedAnchorPath(TABLE_MORE_QUERY_PARAM)
const getRequestedRowKey = () =>
  new URLSearchParams(window.location.search).get(TABLE_ROW_QUERY_PARAM)?.trim() || null
const getRequestedListKey = () =>
  new URLSearchParams(window.location.search).get(LIST_ITEM_QUERY_PARAM)?.trim() || null

const buildUrlWithTabs = (tabs: string[], hash = '') =>
  buildCurrentUrl({ tabs, hash, row: null, list: null }, window.location)

const currentLocationUrl = () =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`

const updateLocationUrl = (url: string, replace = false) => {
  if (url === currentLocationUrl()) return

  if (replace) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)

  rewriteAnchorLinks()
}

const getSelectedTabAnchor = (tabs: HTMLElement) =>
  tabs.querySelector<HTMLButtonElement>(
    '.plugin-tabs--tab[aria-selected="true"][data-tab-anchor]'
  )?.dataset.tabAnchor

const getPanelForTabButton = (button: HTMLButtonElement) => {
  const panelId = button.getAttribute('aria-controls')
  return panelId
    ? (getPageContentRoot()?.querySelector<HTMLElement>(`#${CSS.escape(panelId)}`) ??
        undefined)
    : undefined
}

const getTabPathForGroup = (tabs: HTMLElement) => {
  const groups: HTMLElement[] = []
  let currentTabs: HTMLElement | null = tabs

  while (currentTabs) {
    groups.unshift(currentTabs)
    const parentPanel = currentTabs.parentElement?.closest<HTMLElement>(
      '.plugin-tabs--content[data-tab-anchor]'
    )
    currentTabs = parentPanel?.closest<HTMLElement>('.plugin-tabs') ?? null
  }

  return groups
    .map((group) => getSelectedTabAnchor(group))
    .filter((tab): tab is string => Boolean(tab))
}

const getActiveRowKeyForCurrentContent = () => {
  const key = selectedTableRowKey.value

  if (!key) return null

  const row = document.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"]`)

  if (!row) return null
  if (row.classList.contains('dt-row-hidden')) return null
  if (row.closest('details:not([open])')) return null
  if (row.closest('[hidden]')) return null

  return key
}

const getListItemElements = (key: string) =>
  document.querySelectorAll<HTMLElement>(
    `.WotakuDoc .wotaku-doc li[data-list-key="${CSS.escape(key)}"]`
  )

const syncSelectedListItemElement = (key: string | null = selectedListItemKey.value) => {
  document
    .querySelectorAll<HTMLElement>('.WotakuDoc .wotaku-doc li.li-linked')
    .forEach((item) => {
      item.classList.remove('li-linked')
    })

  if (!key) return

  getListItemElements(key).forEach((item) => {
    item.classList.add('li-linked')
  })
}

const getActiveListKeyForCurrentContent = () => {
  const key = selectedListItemKey.value

  if (!key) return null

  const items = [...getListItemElements(key)]

  if (!items.length) return null

  const visible = items.find(
    (item) =>
      !item.closest('details:not([open])') &&
      !item.closest('[hidden]') &&
      item.getClientRects().length > 0
  )

  return visible ? key : null
}

const updateQueryForSelectedTab = async (tabs: HTMLElement) => {
  await nextTick()
  await nextFrame()

  const tabPath = getTabPathForGroup(tabs)

  if (!tabPath.length) return

  const collapsibles = getOpenCollapsiblePath(tabs)
  const tables = getOpenTableMorePath(tabs)
  const row = getActiveRowKeyForCurrentContent()
  const list = getActiveListKeyForCurrentContent()

  if (!row) setSelectedTableRowKey(null)
  if (!list) setSelectedListItemKey(null)
  syncSelectedListItemElement(list)

  setRequestedTableMoreAnchors(tables)
  updateLocationUrl(
    buildCurrentUrl(
      {
        tabs: tabPath,
        collapsibles,
        more: tables,
        row,
        list
      },
      window.location
    )
  )
}

const queueTabQueryUpdateForSelection = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return

  const button = target.closest<HTMLButtonElement>('.plugin-tabs--tab[role="tab"]')
  const tabs = button?.closest<HTMLElement>('.plugin-tabs')

  if (tabs) void updateQueryForSelectedTab(tabs)
}

const COLLAPSIBLE_SELECTOR = 'details[data-collapsible-anchor]'

const detailsContainsTerms = (d: HTMLElement, terms: string[]) => {
  if (!terms.length) return false

  const text = (d.textContent ?? '').toLowerCase()
  return terms.every((term) => text.includes(term))
}

// Expand tables whose hidden rows hold all searched terms.
const tableContainsTerms = (t: HTMLElement, terms: string[]) => {
  if (!terms.length) return false

  const hiddens = t.querySelectorAll('.dt-row-hidden')
  const text = (
    hiddens.length
      ? Array.from(hiddens)
          .map((h) => h.textContent ?? '')
          .join(' ')
      : (t.textContent ?? '')
  ).toLowerCase()
  return terms.every((term) => text.includes(term))
}

const expandTableMoreEl = (t: HTMLElement) => {
  const shell = t.closest<HTMLElement>('.dt-shell')

  if (shell) expandTableSections(shell)
}

const expandTablesForTerms = (terms: string[]) => {
  if (!terms.length) return

  document.querySelectorAll('table').forEach((t) => {
    if (tableContainsTerms(t, terms)) expandTableMoreEl(t)
  })
}

const scanSectionForTerms = (
  target: HTMLElement,
  terms: string[],
  onDetails: (d: HTMLElement) => void,
  onTable: (t: HTMLElement) => void
) => {
  const tagName = target.tagName

  if (tagName.length !== 2 || tagName[0] !== 'H') return

  const level = +tagName[1]

  if (level < 1 || level > 6 || !terms.length) return

  let sibling = target.nextElementSibling

  while (sibling) {
    const siblingTag = sibling.tagName

    if (siblingTag.length === 2 && siblingTag[0] === 'H' && +siblingTag[1] <= level) break

    if (siblingTag === 'DETAILS') {
      if (detailsContainsTerms(sibling as HTMLElement, terms)) {
        onDetails(sibling as HTMLElement)
      }
    }

    const nested = sibling.getElementsByTagName('details')

    for (let i = 0, len = nested.length; i < len; i++) {
      if (detailsContainsTerms(nested[i], terms)) onDetails(nested[i])
    }

    if (siblingTag === 'TABLE') {
      if (tableContainsTerms(sibling as HTMLElement, terms)) {
        onTable(sibling as HTMLElement)
      }
    }

    const nestedTables = sibling.getElementsByTagName('table')

    for (let i = 0, len = nestedTables.length; i < len; i++) {
      if (tableContainsTerms(nestedTables[i], terms)) {
        onTable(nestedTables[i])
      }
    }

    sibling = sibling.nextElementSibling
  }
}

const getOpenCollapsiblePath = (details: HTMLElement) => {
  const path: string[] = []
  let el: HTMLElement | null = details

  while (el) {
    const current: HTMLElement | null = el.closest(COLLAPSIBLE_SELECTOR)

    if (!current) break

    if ((current as HTMLDetailsElement).open) {
      const anchor = current.dataset.collapsibleAnchor

      if (anchor) path.unshift(anchor)
    }

    el = current.parentElement
  }

  return path
}

const getEnclosingTabPath = (el: HTMLElement) => {
  const panel = el.closest<HTMLElement>('.plugin-tabs--content[data-tab-anchor]')
  const tabs = panel?.closest<HTMLElement>('.plugin-tabs')
  return tabs ? getTabPathForGroup(tabs) : []
}

const updateQueryForCollapsible = async (details: HTMLElement) => {
  await nextTick()
  await nextFrame()

  const collapsiblePath = getOpenCollapsiblePath(details)
  const tabPath = getEnclosingTabPath(details)
  const tables = getOpenTableMorePath()
  const row = getActiveRowKeyForCurrentContent()
  const list = getActiveListKeyForCurrentContent()

  if (!row) setSelectedTableRowKey(null)
  if (!list) setSelectedListItemKey(null)
  syncSelectedListItemElement(list)

  setRequestedTableMoreAnchors(tables)
  updateLocationUrl(
    buildCurrentUrl(
      {
        tabs: tabPath,
        collapsibles: collapsiblePath,
        more: tables,
        row,
        list
      },
      window.location
    )
  )
}

const queueCollapsibleQueryUpdate = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return

  const summary = target.closest<HTMLElement>('summary')
  const details = summary?.parentElement

  if (details instanceof HTMLElement && details.matches(COLLAPSIBLE_SELECTOR)) {
    void updateQueryForCollapsible(details)
  }
}

const updateQueryForTable = async (detail: TableUrlUpdateDetail) => {
  await nextTick()
  await nextFrame()

  const table = detail.table
  const shell = table.matches('.dt-shell')
    ? table
    : (table.closest<HTMLElement>('.dt-shell') ?? table)
  const tables = getOpenTableMorePath()
  const tabPath = getEnclosingTabPath(shell)
  const collapsible = shell.closest<HTMLElement>(COLLAPSIBLE_SELECTOR)
  const collapsiblePath = collapsible ? getOpenCollapsiblePath(collapsible) : undefined
  const row = detail.row ?? null
  const list = getActiveListKeyForCurrentContent()

  if (row) setSelectedTableRowKey(row)
  else if (selectedTableRowKey.value) setSelectedTableRowKey(null)
  if (!list) setSelectedListItemKey(null)
  syncSelectedListItemElement(list)

  setRequestedTableMoreAnchors(tables)
  const nextUrl = buildCurrentUrl(
    {
      ...(tabPath.length ? { tabs: tabPath } : {}),
      ...(collapsiblePath ? { collapsibles: collapsiblePath } : {}),
      more: tables,
      row,
      list
    },
    window.location
  )

  updateLocationUrl(nextUrl, detail.replace)
}

const onTableUrlUpdate = (event: Event) => {
  if (!(event instanceof CustomEvent)) return

  const detail = event.detail as TableUrlUpdateDetail | undefined

  if (!detail?.table) return

  void updateQueryForTable(detail)
}

const selectCollapsiblesByPath = async (collapsiblePath: string[]) => {
  let root: ParentNode | null = getPageContentRoot()
  let opened: HTMLElement | undefined

  for (const anchor of collapsiblePath) {
    const details = await waitForElement(() => {
      if (!root) root = getPageContentRoot()

      return (
        root?.querySelector<HTMLDetailsElement>(
          `details[data-collapsible-anchor="${CSS.escape(anchor)}"]`
        ) ?? null
      )
    })

    if (!details) return opened

    opened = details

    if (!details.open) {
      details.open = true
      await nextTick()
      await nextFrame()
    }

    root = details
  }

  return opened
}

const getOpenTableMorePath = (root: ParentNode = document) => {
  const anchors: string[] = []

  root.querySelectorAll<HTMLElement>('.dt-shell[data-open-more]').forEach((shell) => {
    for (const anchor of parseAnchorList(shell.dataset.openMore)) {
      if (!anchors.includes(anchor)) anchors.push(anchor)
    }
  })

  return anchors
}

const TAB_LINK_MARKER = 'tab-'

const rewriteAnchorLinks = () => {
  const origin = window.location.origin
  const pathname = window.location.pathname

  document
    .querySelectorAll<HTMLAnchorElement>('.WotakuDoc .wotaku-doc a[href]')
    .forEach((link) => {
      // Accept either the original `#…` form or a previously-rewritten absolute URL.
      const raw = link.getAttribute('href') ?? ''
      let fragment: string | null = null

      if (raw.startsWith('#') && raw.length > 1) {
        fragment = raw.slice(1)
      } else if (raw.startsWith(origin + pathname + '#')) {
        fragment = raw.slice((origin + pathname + '#').length)
      } else if (raw.startsWith(origin + pathname + '?')) {
        // Already rewritten as a tab link — re-derive the tab name and re-stamp.
        const qs = raw.slice((origin + pathname + '?').length).split('#')[0]
        const tabName = new URLSearchParams(qs).get(TAB_QUERY_PARAM)

        if (tabName) {
          const href = `${origin}${pathname}?${TAB_QUERY_PARAM}=${encodeURIComponent(
            tabName
          )}`

          if (link.getAttribute('href') !== href) {
            link.setAttribute('href', href)
          }
        }

        return
      } else {
        return
      }

      const isTabLink = fragment.startsWith(TAB_LINK_MARKER)
      const name = (isTabLink ? fragment.slice(TAB_LINK_MARKER.length) : fragment).trim()

      if (!name) return

      // Use absolute URLs so the browser's Copy Link has nothing to merge with
      // the current ?tabs= query.
      const href = isTabLink
        ? `${origin}${pathname}?${TAB_QUERY_PARAM}=${encodeURIComponent(name)}`
        : `${origin}${pathname}#${name}`

      if (link.getAttribute('href') !== href) link.setAttribute('href', href)
    })
}

const waitForElement = async <T extends Element>(
  find: () => T | null | undefined
): Promise<T | null> => {
  for (let attempt = 0; attempt < 4; attempt++) {
    const element = find()

    if (element) return element

    if (attempt < 3) {
      await nextTick()
      await nextFrame()
    }
  }

  return null
}

const selectTabsByPath = async (tabPath: string[]) => {
  let root: ParentNode | null = getPageContentRoot()
  let selectedTabs: HTMLElement | undefined

  for (const anchor of tabPath) {
    const button = await waitForElement(() => {
      if (!root) root = getPageContentRoot()

      return (
        root?.querySelector<HTMLButtonElement>(
          `.plugin-tabs--tab[role="tab"][data-tab-anchor="${CSS.escape(anchor)}"]`
        ) ?? null
      )
    })

    if (!button) return selectedTabs

    const tabs = button.closest<HTMLElement>('.plugin-tabs')

    if (!tabs) return selectedTabs

    selectedTabs = tabs

    if (button.getAttribute('aria-selected') !== 'true') {
      button.click()
      await nextTick()
      await nextFrame()
    }

    root = getPanelForTabButton(button) ?? tabs
  }

  return selectedTabs
}

const selectLegacyTabHash = async (hash: string) => {
  const button = getPageContentRoot()?.querySelector<HTMLButtonElement>(
    `.plugin-tabs--tab[role="tab"][data-tab-anchor="${CSS.escape(hash)}"]`
  )

  if (!button) return

  if (button.getAttribute('aria-selected') !== 'true') {
    button.click()
    await nextTick()
    await nextFrame()
  }

  const tabs = button.closest<HTMLElement>('.plugin-tabs')

  if (tabs) {
    updateLocationUrl(
      buildCurrentUrl(
        {
          tabs: [hash],
          more: getOpenTableMorePath(tabs),
          row: null,
          list: null
        },
        window.location
      ),
      true
    )
  }

  return tabs
}

const getSelectedTabScrollTarget = (tabs: HTMLElement) => {
  const selectedTab = tabs.querySelector<HTMLButtonElement>(
    '.plugin-tabs--tab[aria-selected="true"]'
  )
  return selectedTab ? (getPanelForTabButton(selectedTab) ?? tabs) : tabs
}

const scrollToElement = (target: HTMLElement, smooth = true, focus = true) => {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const navBar = document.querySelector<HTMLElement>('.WotakuNavBar')
      const navOffset = navBar ? navBar.offsetHeight : 0
      window.scrollTo({
        top: target.getBoundingClientRect().top + window.scrollY - navOffset,
        behavior:
          smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'smooth'
            : 'auto'
      })
      if (!focus) return
      target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
    })
  })
}

const openCollapsibles = async (target: HTMLElement) => {
  const activeTarget = target
  let scrollTarget = getScrollTargetForAnchor(activeTarget)
  let el: HTMLElement | null = activeTarget

  while ((el = el.closest('details'))) {
    el.open = true
    scrollTarget = el
    el = el.parentElement
  }

  const tagName = activeTarget.tagName

  if (tagName.length === 2 && tagName[0] === 'H') {
    const terms = getSearchTerms(searchQuery)
    scanSectionForTerms(
      activeTarget,
      terms,
      (d) => {
        ;(d as HTMLDetailsElement).open = true

        if (scrollTarget === activeTarget) scrollTarget = d
      },
      (t) => {
        expandTableMoreEl(t)

        if (scrollTarget === activeTarget) scrollTarget = t
      }
    )
  }

  await nextTick()
  await nextFrame()

  scrollToElement(scrollTarget)
}

const resetSearchNavigation = () => {
  searchNavigated = false
  searchQuery = ''
  searchResultText = ''
}

const tryOpenAnchoredContent = async () => {
  await nextTick()
  await nextFrame()

  const currentPath = route.path
  const pageChanged = currentPath !== lastTableStatePath
  lastTableStatePath = currentPath
  const requestedRow = getRequestedRowKey()
  const rowTarget = requestedRow ? route.data?.tableTargets?.[requestedRow] : undefined
  const requestedList = getRequestedListKey()
  const listTarget = requestedList ? route.data?.listTargets?.[requestedList] : undefined
  const requestedTabs = getRequestedTabPath()
  const requestedCollapsibles = getRequestedCollapsiblePath()
  const requestedTables = getRequestedTableMorePath()
  const moreTarget =
    !rowTarget && !listTarget
      ? requestedTables
          .map((anchor) => route.data?.tableMoreTargets?.[anchor])
          .find(Boolean)
      : undefined
  const targetTabPath = rowTarget?.tabPath ?? listTarget?.tabPath ?? moreTarget?.tabPath
  const activeTabPath = targetTabPath?.length ? targetTabPath : requestedTabs
  const selectedTabs = activeTabPath.length
    ? await selectTabsByPath(activeTabPath)
    : undefined
  const targetCollapsiblePath =
    rowTarget?.collapsiblePath ??
    listTarget?.collapsiblePath ??
    moreTarget?.collapsiblePath
  const activeCollapsiblePath = targetCollapsiblePath?.length
    ? targetCollapsiblePath
    : requestedCollapsibles
  const openedCollapsible = activeCollapsiblePath.length
    ? await selectCollapsiblesByPath(activeCollapsiblePath)
    : undefined
  const requestedMoreAnchors = [
    ...requestedTables,
    ...(rowTarget?.moreAnchor ? [rowTarget.moreAnchor] : [])
  ]
  const explicitMoreAnchors = requestedMoreAnchors.length > 0
  const uniqueMoreAnchors = [...new Set(requestedMoreAnchors)]

  // Reset sections only for explicit anchor URLs or page changes.
  if (explicitMoreAnchors || pageChanged) {
    setRequestedTableMoreAnchors(uniqueMoreAnchors)
  }

  if (requestedRow) {
    if (rowTarget) {
      setSelectedTableRowKey(requestedRow)
    } else {
      setSelectedTableRowKey(null)
      updateLocationUrl(buildCurrentUrl({ row: null }, window.location), true)
    }
  } else if (selectedTableRowKey.value) {
    setSelectedTableRowKey(null)
  }

  if (requestedList) {
    if (listTarget) {
      setSelectedListItemKey(requestedList)
    } else {
      setSelectedListItemKey(null)
      updateLocationUrl(buildCurrentUrl({ list: null }, window.location), true)
    }
  } else if (selectedListItemKey.value) {
    setSelectedListItemKey(null)
  }

  syncSelectedListItemElement()

  await nextTick()
  await nextFrame()

  let openedRow: HTMLElement | undefined

  if (requestedRow && rowTarget) {
    const findRow = () =>
      document.querySelector<HTMLElement>(
        `[data-row-key="${CSS.escape(requestedRow)}"]`
      ) ?? undefined

    openedRow = findRow()

    for (let attempt = 0; attempt < 4; attempt++) {
      const row = openedRow ?? findRow()

      if (row && !row.classList.contains('dt-row-hidden')) {
        openedRow = row
        break
      }

      await nextTick()
      await nextFrame()
      openedRow = findRow() ?? row
    }
  }

  let openedList: HTMLElement | undefined

  if (requestedList && listTarget) {
    const findList = () =>
      [...getListItemElements(requestedList)].find(
        (item) =>
          !item.closest('details:not([open])') &&
          !item.closest('[hidden]') &&
          item.getClientRects().length > 0
      )

    openedList = findList()

    for (let attempt = 0; attempt < 4; attempt++) {
      const item = openedList ?? findList()

      if (item) {
        openedList = item
        break
      }

      await nextTick()
      await nextFrame()
      openedList = findList() ?? item
    }
  }

  let openedTable: HTMLElement | undefined

  if (uniqueMoreAnchors.length) {
    const toggle = document.querySelector<HTMLElement>(
      `.dt-more-toggle[data-more-anchor="${CSS.escape(uniqueMoreAnchors[0])}"]`
    )
    const shell = toggle?.closest<HTMLElement>('.dt-shell')
    openedTable = shell?.querySelector<HTMLElement>('.dt-table') ?? shell ?? undefined
  }

  if (requestedRow && rowTarget && openedRow) {
    if (searchNavigated) {
      highlightSearchResult(openedRow.closest<HTMLElement>('.dt-shell') ?? openedRow)
      await nextTick()
      await nextFrame()
      resetSearchNavigation()
    }

    scrollToElement(openedRow, false, false)
    return
  }

  if (requestedList && listTarget && openedList) {
    syncSelectedListItemElement(requestedList)

    if (searchNavigated) {
      highlightSearchResult(openedList)
      await nextTick()
      await nextFrame()
      resetSearchNavigation()
    }

    scrollToElement(openedList, false, false)
    return
  }

  const hash = window.location.hash.slice(1)

  if (!hash) {
    const scrollTarget =
      openedRow ??
      openedList ??
      openedCollapsible ??
      (selectedTabs
        ? getSelectedTabScrollTarget(selectedTabs)
        : (document.querySelector<HTMLElement>('.WotakuDoc') ?? undefined))

    if (searchNavigated) {
      const terms = getSearchTerms(searchQuery)
      scrollTarget?.querySelectorAll('table').forEach((t) => {
        if (tableContainsTerms(t, terms)) expandTableMoreEl(t)
      })
      highlightSearchResult(scrollTarget)
      await nextTick()
      await nextFrame()
      const tablePath = getOpenTableMorePath()

      if (tablePath.length) {
        updateLocationUrl(
          buildCurrentUrl(
            {
              more: tablePath,
              row: getActiveRowKeyForCurrentContent(),
              list: getActiveListKeyForCurrentContent()
            },
            window.location
          ),
          true
        )
      }
    }

    resetSearchNavigation()

    if (openedRow) {
      scrollToElement(openedRow, false, false)
    } else if (openedList) {
      scrollToElement(openedList, false, false)
    } else if (openedCollapsible) {
      scrollToElement(openedCollapsible, false, false)
    } else if (selectedTabs) {
      scrollToElement(getSelectedTabScrollTarget(selectedTabs), false, false)
    } else if (openedTable) {
      scrollToElement(openedTable, false, false)
    }

    return
  }

  let target = getTargetByHash(hash)

  if (!target && !activeTabPath.length) {
    const legacyTabs = await selectLegacyTabHash(hash)

    if (legacyTabs) {
      resetSearchNavigation()
      scrollToElement(getSelectedTabScrollTarget(legacyTabs), false, false)
      return
    }
  }

  if (!target) {
    if (searchNavigated) resetSearchNavigation()

    return
  }

  if (searchNavigated) {
    await openCollapsibles(target)
    highlightSearchResult(target)
    const collapsiblePath = getOpenCollapsiblePath(target)
    const tablePath = getOpenTableMorePath()

    if (collapsiblePath.length || tablePath.length) {
      const tabPath = getEnclosingTabPath(target)
      updateLocationUrl(
        buildCurrentUrl(
          {
            tabs: tabPath.length ? tabPath : undefined,
            collapsibles: collapsiblePath,
            more: tablePath
          },
          window.location
        ),
        true
      )
    }

    resetSearchNavigation()
    return
  }

  const isTabRelatedTarget =
    target.classList.contains('tab-search-heading') ||
    Boolean(target.closest('.plugin-tabs'))

  if (
    !isTabRelatedTarget &&
    new URLSearchParams(window.location.search).has(TAB_QUERY_PARAM)
  ) {
    updateLocationUrl(buildUrlWithTabs([], hash), true)
    scrollToElement(getScrollTargetForAnchor(target), false)
    return
  }

  if (target.classList.contains('tab-search-heading')) {
    const tabs = target.closest<HTMLElement>('.plugin-tabs')

    if (tabs) {
      updateLocationUrl(buildUrlWithTabs(getTabPathForGroup(tabs)), true)
    }
  }

  if (selectedTabs || target.classList.contains('tab-search-heading')) {
    scrollToElement(getScrollTargetForAnchor(target), false)
  }
}

const rewriteAnchorLinksDeferred = () => nextTick(() => rewriteAnchorLinks())

let outlineFollowObserver: MutationObserver | null = null
let outlineFollowRaf = 0

const followActiveOutlineLink = () => {
  cancelAnimationFrame(outlineFollowRaf)

  outlineFollowRaf = requestAnimationFrame(() => {
    const activeLink = document.querySelector<HTMLElement>(
      '.WotakuDocAsideOutline a.outline-link.active'
    )
    const scroller = activeLink?.closest<HTMLElement>('.aside-container')

    if (!activeLink || !scroller) return

    const linkRect = activeLink.getBoundingClientRect()
    const scrollerRect = scroller.getBoundingClientRect()
    const margin = 32

    if (linkRect.top < scrollerRect.top + margin) {
      scroller.scrollTop += linkRect.top - scrollerRect.top - margin
    } else if (linkRect.bottom > scrollerRect.bottom - margin) {
      scroller.scrollTop += linkRect.bottom - scrollerRect.bottom + margin
    }
  })
}

const setupOutlineFollow = () => {
  outlineFollowObserver?.disconnect()
  outlineFollowObserver = null

  const outline = document.querySelector('.WotakuDocAsideOutline')

  if (!outline) return

  outlineFollowObserver = new MutationObserver((mutations) => {
    if (
      mutations.some(
        (mutation) =>
          mutation.type === 'childList' ||
          (mutation.target instanceof HTMLElement &&
            mutation.target.matches('a.outline-link'))
      )
    ) {
      followActiveOutlineLink()
    }
  })

  outlineFollowObserver.observe(outline, {
    attributes: true,
    attributeFilter: ['class'],
    childList: true,
    subtree: true
  })
  followActiveOutlineLink()
}

onMounted(tryOpenAnchoredContent)
onMounted(rewriteAnchorLinksDeferred)
onMounted(() => nextTick(setupOutlineFollow))
watch(
  () => route.data,
  () => {
    void tryOpenAnchoredContent()
    rewriteAnchorLinksDeferred()
    nextTick(setupOutlineFollow)
    nextTick(setupManualCopyButtons)
  },
  { flush: 'post' }
)
onMounted(() => {
  router.onAfterRouteChange = async () => {
    await tryOpenAnchoredContent()
    rewriteAnchorLinksDeferred()
  }
})
onUnmounted(() => {
  router.onAfterRouteChange = undefined
})
watch(() => route.hash, tryOpenAnchoredContent, { flush: 'post' })

function onSidebarEnter() {
  sidebarRef.value?.focus()
}

interface BreadcrumbItem {
  text: string
  link?: string
}

const buildBreadcrumbs = (
  items: Theme.SidebarItem[],
  currentPath: string
): BreadcrumbItem[] => {
  for (const item of items) {
    // Check if this item matches the current path
    if (item.link === currentPath) {
      return [
        {
          text: item.text!.replace('mr-2 block w-4 h-4 bg-cover', '').trim(),
          link: item.link
        }
      ]
    }

    // Check nested items
    if (item.items) {
      const nestedBreadcrumbs = buildBreadcrumbs(item.items, currentPath)

      if (nestedBreadcrumbs.length > 0) {
        return [
          {
            text: item.text!.replace('mr-2 block w-4 h-4 bg-cover', '').trim(),
            link: item.link
          },
          ...nestedBreadcrumbs
        ]
      }
    }
  }

  return []
}

const breadcrumbs = computed(() => {
  const currentPath = route.path
  // @ts-expect-error
  return buildBreadcrumbs(sidebar, currentPath)
})

const { effectsEnabled } = useEffects()
const { compactBarEnabled, compactBarFloatEnabled } = useCompactBar()
const { compactTableEnabled } = useCompactTable()
const { tableStripedEnabled } = useTableStriped()
const showNavbarActions = computed(
  () => !(compactBarFloatEnabled.value && routeSidebar.value.length > 0 && !island.value)
)

watchEffect(() => {
  if (import.meta.env.SSR) return

  // Effects are on by default; the class strips blur/transitions/scaling.
  document.documentElement.classList.toggle('effects-disabled', !effectsEnabled.value)
})

if (!import.meta.env.SSR) {
  // Sync after storage loads; the head script sets the class before paint.
  onMounted(() => {
    document.documentElement.classList.toggle('compact-bar', compactBarEnabled.value)
    document.documentElement.classList.toggle(
      'compact-bar-float',
      compactBarFloatEnabled.value
    )
    document.documentElement.classList.toggle('compact-table', compactTableEnabled.value)
    document.documentElement.classList.toggle('table-striped', tableStripedEnabled.value)
  })

  watch(compactBarEnabled, (enabled) => {
    document.documentElement.classList.toggle('compact-bar', enabled)
  })

  watch(compactBarFloatEnabled, (enabled) => {
    document.documentElement.classList.toggle('compact-bar-float', enabled)
  })

  watch(compactTableEnabled, (enabled) => {
    document.documentElement.classList.toggle('compact-table', enabled)
  })

  watch(tableStripedEnabled, (enabled) => {
    document.documentElement.classList.toggle('table-striped', enabled)
  })
}

const { faviconsEnabled } = useFavicons()

watch(
  faviconsEnabled,
  (enabled) => {
    if (import.meta.env.SSR) return

    if (enabled) nextTick(() => applyFavicons(document))
    else removeFavicons()
  },
  { immediate: true }
)

watch(
  () => route.path,
  () =>
    nextTick(() => {
      if (faviconsEnabled.value) applyFavicons(document)
    }),
  { flush: 'post' }
)

const accentColor = useStorage(AccentColorStorageKey, 'ayanami')
const accentBg = useStorage(AccentBgStorageKey, false)
const accentBgStrength = useStorage(AccentBgStrengthStorageKey, 60)

const normalizeAccentBgStrength = (value: unknown) => {
  const parsed = Number.parseInt(String(value))
  if (!Number.isFinite(parsed)) return 60
  return Math.min(100, Math.max(1, Math.round(parsed)))
}

let tintHue = '0'
let tintScale = '0'
let tintActive = false
let lastIntensity = ''
let tintFrame = 0
let isTintScrubbing = false

const applyAccentTheme = () => {
  if (import.meta.env.SSR) return

  const palette = accentPalettes[accentColor.value] ?? accentPalettes.ayanami
  const shades =
    'dark' in palette ? (isDark.value ? palette.dark : palette.light) : palette
  const el = document.documentElement

  if (isDark.value) {
    el.style.setProperty('--wotaku-c-brand-1', shades['400'])
    el.style.setProperty('--wotaku-c-brand-2', shades['500'])
    el.style.setProperty('--wotaku-c-brand-3', shades['700'])
    el.style.setProperty(
      '--wotaku-c-brand-soft',
      `color-mix(in srgb, ${shades['500']} 20%, transparent)`
    )
    el.style.setProperty(
      '--wotaku-c-sidebar-active',
      `color-mix(in srgb, ${shades['500']} 15%, transparent)`
    )
  } else {
    el.style.setProperty('--wotaku-c-brand-1', shades['500'])
    el.style.setProperty('--wotaku-c-brand-2', shades['600'])
    el.style.setProperty('--wotaku-c-brand-3', shades['800'])
    el.style.setProperty(
      '--wotaku-c-brand-soft',
      `color-mix(in srgb, ${shades['400']} 40%, transparent)`
    )
    el.style.setProperty(
      '--wotaku-c-sidebar-active',
      `color-mix(in srgb, ${shades['800']} 15%, transparent)`
    )
  }

  const parsed = shades['500'].match(/oklch\(\s*[\d.]+\s+([\d.]+)\s+([\d.]+)/)
  if (parsed) {
    // Scale tint by accent chroma so grayscale accents stay gray.
    tintHue = parsed[2]
    tintScale = String(Math.min(1, Number(parsed[1]) / 0.1) * 1.5)
    el.style.setProperty('--wotaku-accent-bg-hue', tintHue)
    el.style.setProperty('--wotaku-accent-bg-scale', tintScale)
  }
}

const currentTintStrength = () =>
  normalizeAccentBgStrength(accentBgStrengthPreview.value ?? accentBgStrength.value)

const applyAccentTint = () => {
  if (import.meta.env.SSR) return

  const el = document.documentElement
  const strength = currentTintStrength()
  const active = accentBg.value && strength > 0

  if (!active) {
    tintActive = false
    lastIntensity = ''
    el.removeAttribute('data-accent-bg')
    el.style.removeProperty('--wotaku-accent-bg-intensity')
    return
  }

  if (!tintActive) {
    tintActive = true
    el.setAttribute('data-accent-bg', '')
  }

  const intensity = String(strength / 100)
  if (intensity !== lastIntensity) {
    lastIntensity = intensity
    el.style.setProperty('--wotaku-accent-bg-intensity', intensity)
  }
}

const cancelTintFrame = () => {
  if (!tintFrame) return
  cancelAnimationFrame(tintFrame)
  tintFrame = 0
}

// Coalesce preview updates to one per frame; commits apply immediately.
const scheduleAccentTint = () => {
  if (import.meta.env.SSR) return

  if (accentBgStrengthPreview.value === null) {
    cancelTintFrame()
    applyAccentTint()
    return
  }

  if (tintFrame) return
  tintFrame = requestAnimationFrame(() => {
    tintFrame = 0
    applyAccentTint()
  })
}

watch([accentColor, isDark], () => applyAccentTheme(), { immediate: true })
watch([accentBg, accentBgStrengthPreview, accentBgStrength], () => scheduleAccentTint(), {
  immediate: true
})
watch(accentBgStrengthPreview, (preview) => {
  if (import.meta.env.SSR) return
  const scrubbing = preview !== null
  if (isTintScrubbing === scrubbing) return
  isTintScrubbing = scrubbing
  document.documentElement.classList.toggle('accent-tint-scrubbing', scrubbing)
})

onUnmounted(() => {
  if (import.meta.env.SSR) return
  cancelTintFrame()
  if (isTintScrubbing) {
    isTintScrubbing = false
    document.documentElement.classList.remove('accent-tint-scrubbing')
  }
})

function initTitleOnly() {
  document.querySelectorAll('.custom-block').forEach((block) => {
    const children = [...block.children]
    const hasOnlyTitle = children.every((el) =>
      el.classList.contains('custom-block-title')
    )

    if (hasOnlyTitle) block.classList.add('title-only')
  })
}

function initCopyButtonsInRoot(root: ParentNode) {
  root.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    const headers = table.querySelectorAll<HTMLTableCellElement>('thead th')
    let manualColIndex = -1
    headers.forEach((th, i) => {
      if (th.textContent?.trim() === 'Manual') manualColIndex = i
    })

    if (manualColIndex === -1) return

    // Track how many more rows each column is occupied by a rowspan from above
    const colOccupied: number[] = []

    table.querySelectorAll<HTMLTableRowElement>('tbody tr').forEach((row) => {
      const cells = Array.from(row.querySelectorAll('td'))
      let cellIdx = 0
      let col = 0
      let manualCell: HTMLTableCellElement | null = null

      while (col <= manualColIndex) {
        // Column occupied by a rowspan from a previous row — skip it
        if ((colOccupied[col] ?? 0) > 0) {
          colOccupied[col]--
          col++
          continue
        }

        if (cellIdx >= cells.length) break

        const cell = cells[cellIdx++]
        const colspan = cell.colSpan || 1
        const rowspan = cell.rowSpan || 1

        // Register future occupation for rowspan > 1
        if (rowspan > 1) {
          for (let c = col; c < col + colspan; c++) {
            colOccupied[c] = (colOccupied[c] ?? 0) + (rowspan - 1)
          }
        }

        if (col <= manualColIndex && col + colspan > manualColIndex) {
          manualCell = cell
        }

        col += colspan
      }

      if (!manualCell || manualCell.querySelector('.manual-copy-btn')) return

      const link = manualCell.querySelector<HTMLAnchorElement>('a[href]')

      if (!link) return

      const url = link.getAttribute('href')!

      const btn = document.createElement('button')
      btn.className = 'manual-copy-btn'
      btn.title = 'Copy URL'
      const icon = document.createElement('span')
      icon.className = 'i-hugeicons:copy'
      btn.appendChild(icon)

      btn.addEventListener('click', async (e) => {
        e.preventDefault()

        try {
          await writeClipboard(url)
          icon.className = 'i-hugeicons:check'
          btn.classList.add('copied')
          setTimeout(() => {
            icon.className = 'i-hugeicons:copy'
            btn.classList.remove('copied')
          }, 2000)
        } catch {}
      })

      manualCell.classList.add('has-manual-copy')
      manualCell.appendChild(btn)
    })
  })
}

let copyButtonObserver: MutationObserver | null = null

function setupManualCopyButtons() {
  initCopyButtonsInRoot(document)

  copyButtonObserver?.disconnect()
  copyButtonObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof HTMLElement)) continue

        if (node.classList.contains('plugin-tabs--content')) {
          initCopyButtonsInRoot(node)
          if (faviconsEnabled.value) applyFavicons(node)
          reapplyHighlightIfNeeded(node)
        } else {
          node.querySelectorAll<HTMLElement>('.plugin-tabs--content').forEach((panel) => {
            initCopyButtonsInRoot(panel)
            if (faviconsEnabled.value) applyFavicons(panel)
            reapplyHighlightIfNeeded(panel)
          })
        }
      }
    }
  })
  copyButtonObserver.observe(document.body, { childList: true, subtree: true })
}

watch(
  () => route.path,
  () => {
    highlightTerm = ''
    highlightTabPath = null
    nextTick(() => {
      initTitleOnly()
      setupManualCopyButtons()
    })
  },
  { flush: 'post' }
)

onMounted(() => {
  if (import.meta.env.SSR) return

  initTitleOnly()
  nextTick(setupManualCopyButtons)
  window.addEventListener(TABLE_URL_UPDATE_EVENT, onTableUrlUpdate)

  // Icon tooltip: fixed-position popup appended to <body> to escape table overflow clipping
  const tooltipEl = document.createElement('div')
  tooltipEl.className = 'icon-tip-popup'
  tooltipEl.setAttribute('role', 'tooltip')
  tooltipEl.setAttribute('aria-hidden', 'true')
  document.body.appendChild(tooltipEl)

  let hoveredIcon: HTMLElement | null = null
  let focusedIcon: HTMLElement | null = null
  let touchIcon: HTMLElement | null = null
  let lastInputType = ''
  let hoverHideTimer: ReturnType<typeof setTimeout> | undefined

  // Interactive icons keep their native action.
  const isInteractiveIcon = (icon: HTMLElement) =>
    !!icon.closest('button, a[href], summary, [role="button"]')

  const isTooltipVisible = () => tooltipEl.classList.contains('visible')

  const showTooltip = (target: HTMLElement | null) => {
    const tip = target?.dataset.tip

    if (!target || !tip) {
      tooltipEl.classList.remove('visible')
      tooltipEl.setAttribute('aria-hidden', 'true')
      return
    }

    tooltipEl.textContent = tip
    tooltipEl.classList.add('visible')
    tooltipEl.setAttribute('aria-hidden', 'false')

    const rect = target.getBoundingClientRect()
    const tipWidth = tooltipEl.offsetWidth
    const tipHeight = tooltipEl.offsetHeight
    let left = rect.left + rect.width / 2 - tipWidth / 2
    left = Math.max(8, Math.min(left, window.innerWidth - tipWidth - 8))
    const top = rect.top - tipHeight - 6 < 8 ? rect.bottom + 6 : rect.top - tipHeight - 6

    tooltipEl.style.left = `${left}px`
    tooltipEl.style.top = `${top}px`
  }

  const hideTooltip = () => {
    clearTimeout(hoverHideTimer)
    hoveredIcon = focusedIcon = touchIcon = null
    showTooltip(null)
  }

  const onTooltipHover = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return

    const element = e.target as HTMLElement | null

    if (!element) return

    if (tooltipEl.contains(element)) {
      clearTimeout(hoverHideTimer)
      return
    }

    const icon = element.closest<HTMLElement>('.icon-tip')

    if (!icon) return

    clearTimeout(hoverHideTimer)
    touchIcon = null
    hoveredIcon = icon
    showTooltip(icon)
  }

  const onTooltipLeave = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return

    const next = e.relatedTarget as Node | null

    if (next && (hoveredIcon?.contains(next) || tooltipEl.contains(next))) return

    clearTimeout(hoverHideTimer)
    hoverHideTimer = setTimeout(() => {
      hoveredIcon = null
      showTooltip(focusedIcon ?? touchIcon)
    }, 100)
  }

  const onTooltipPointerDown = (e: PointerEvent) => {
    lastInputType = e.pointerType
  }

  const onTooltipFocus = (e: FocusEvent) => {
    // Pointer-driven focus (mouse/touch/pen) must not trigger hover hints.
    if (lastInputType && lastInputType !== 'keyboard') return

    const element = e.target as HTMLElement | null

    if (!element) return

    focusedIcon =
      element.closest<HTMLElement>('.icon-tip') ??
      element.querySelector<HTMLElement>('.icon-tip')
    showTooltip(focusedIcon ?? hoveredIcon ?? touchIcon)
  }

  const onTooltipBlur = () => {
    focusedIcon = null
    showTooltip(hoveredIcon ?? touchIcon)
  }

  const onTooltipKey = (e: KeyboardEvent) => {
    lastInputType = 'keyboard'

    if (e.key === 'Escape') hideTooltip()
  }

  const onTooltipClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null

    if (!target) return

    if (lastInputType === 'touch') {
      const icon = target.closest<HTMLElement>('.icon-tip')

      if (icon && !isInteractiveIcon(icon)) {
        if (touchIcon === icon && isTooltipVisible()) {
          hideTooltip()
        } else {
          clearTimeout(hoverHideTimer)
          hoveredIcon = focusedIcon = null
          touchIcon = icon
          showTooltip(icon)
        }

        return
      }

      hideTooltip()
      return
    }

    if (target.closest('.icon-tip') || !tooltipEl.contains(target)) hideTooltip()
  }

  document.addEventListener('pointerover', onTooltipHover)
  document.addEventListener('pointerout', onTooltipLeave)
  document.addEventListener('pointerdown', onTooltipPointerDown)
  document.addEventListener('focusin', onTooltipFocus)
  document.addEventListener('focusout', onTooltipBlur)
  document.addEventListener('keydown', onTooltipKey)
  document.addEventListener('click', onTooltipClick)
  document.addEventListener('scroll', hideTooltip, true)
  window.addEventListener('resize', hideTooltip)
  watch(() => route.path, hideTooltip)

  const onCaptureClick = (e: MouseEvent) => {
    if (!e.isTrusted) return

    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]')

    if (!link) return

    const raw = link.getAttribute('href') ?? ''

    // Accept hash-form tab links and already-rewritten query-form links.
    const tabFromHash = raw.startsWith('#' + TAB_LINK_MARKER)
      ? raw.slice(1 + TAB_LINK_MARKER.length)
      : null
    let tabFromQuery: string | null = null

    if (
      !e.defaultPrevented &&
      !tabFromHash &&
      raw.includes(`?${TAB_QUERY_PARAM}=`) &&
      !raw.includes('#')
    ) {
      try {
        const url = new URL(raw, window.location.href)
        const samePage =
          url.origin === window.location.origin &&
          url.pathname === window.location.pathname
        tabFromQuery = samePage ? url.searchParams.get(TAB_QUERY_PARAM) : null
      } catch {
        tabFromQuery = null
      }
    }

    const tabName = tabFromHash ?? tabFromQuery

    if (tabName) {
      e.preventDefault()
      e.stopImmediatePropagation()
      setSelectedTableRowKey(null)
      setSelectedListItemKey(null)
      syncSelectedListItemElement(null)
      setRequestedTableMoreAnchors([])
      updateLocationUrl(
        buildCurrentUrl(
          {
            tabs: [tabName],
            more: [],
            row: null,
            list: null
          },
          window.location
        )
      )
      void (async () => {
        const tabs = await selectTabsByPath([tabName])

        if (tabs) scrollToElement(getSelectedTabScrollTarget(tabs), false, false)
      })()
      return
    }

    // Only intercept when ?tabs= is present — otherwise let the router handle normally.
    if (!new URLSearchParams(window.location.search).has(TAB_QUERY_PARAM)) {
      return
    }

    let hash: string | null = null

    if (raw.startsWith('#') && raw.length > 1) {
      hash = raw.slice(1)
    } else if (raw.startsWith(window.location.pathname + '#')) {
      hash = raw.slice(window.location.pathname.length + 1)
    }

    if (!hash) return

    e.preventDefault()
    // Outline handlers still need to focus the heading and close their dropdown.
    if (!link.classList.contains('outline-link')) e.stopImmediatePropagation()
    window.history.pushState(null, '', `${window.location.pathname}#${hash}`)
    rewriteAnchorLinks()
    void tryOpenAnchoredContent()
  }

  document.addEventListener('click', onCaptureClick, { capture: true })

  useEventListener(document, 'click', (e: MouseEvent) => {
    if (!e.isTrusted) return

    queueTabQueryUpdateForSelection(e.target)
    queueCollapsibleQueryUpdate(e.target)
  })

  useEventListener(document, 'keydown', (e: KeyboardEvent) => {
    if (!e.isTrusted || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      return
    }

    queueTabQueryUpdateForSelection(e.target)
  })

  onUnmounted(() => {
    document.removeEventListener('click', onCaptureClick, { capture: true })
    document.removeEventListener('pointerover', onTooltipHover)
    document.removeEventListener('pointerout', onTooltipLeave)
    document.removeEventListener('pointerdown', onTooltipPointerDown)
    document.removeEventListener('focusin', onTooltipFocus)
    document.removeEventListener('focusout', onTooltipBlur)
    document.removeEventListener('keydown', onTooltipKey)
    document.removeEventListener('click', onTooltipClick)
    document.removeEventListener('scroll', hideTooltip, true)
    window.removeEventListener('resize', hideTooltip)
    window.removeEventListener(TABLE_URL_UPDATE_EVENT, onTableUrlUpdate)
    clearTimeout(hoverHideTimer)
    tooltipEl.remove()
  })

  // Arrow key scrolling + Escape close for sidebars and content
  let activeScrollTarget: HTMLElement | Window = window

  useEventListener(document, 'pointerdown', (e: PointerEvent) => {
    const el = e.target as HTMLElement

    if (homeSidebarOpen.value && sidebarRef.value?.contains(el)) {
      activeScrollTarget = sidebarRef.value
    } else if (el.closest('.WotakuSidebar')) {
      activeScrollTarget = el.closest('.WotakuSidebar') as HTMLElement
    } else {
      activeScrollTarget = window
    }
  })

  const pxPerFrame = 18
  let scrollDirection = 0
  let scrollRaf = 0

  function tickScroll() {
    if (!scrollDirection) return

    activeScrollTarget.scrollBy({ top: scrollDirection * pxPerFrame })
    scrollRaf = requestAnimationFrame(tickScroll)
  }

  function stopScroll() {
    scrollDirection = 0
    cancelAnimationFrame(scrollRaf)
  }

  useEventListener(document, 'keydown', (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Escape') {
      return
    }

    if (
      e.defaultPrevented ||
      (e.target instanceof Element && e.target.closest('#mobile-navigation-panel'))
    )
      return

    if (e.key === 'Escape') {
      if (homeSidebarOpen.value) homeSidebarOpen.value = false

      return
    }

    e.preventDefault()
    const dir = e.key === 'ArrowDown' ? 1 : -1

    if (scrollDirection === dir) return

    scrollDirection = dir
    cancelAnimationFrame(scrollRaf)
    scrollRaf = requestAnimationFrame(tickScroll)
  })

  useEventListener(document, 'keyup', (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') stopScroll()
  })

  onUnmounted(stopScroll)
})

onUnmounted(() => {
  outlineFollowObserver?.disconnect()
  copyButtonObserver?.disconnect()
  cancelAnimationFrame(outlineFollowRaf)
})
</script>

<template>
  <Layout>
    <template #layout-top>
      <!-- Home sidebar menu -->
      <template v-if="isHome">
        <Transition name="home-fade">
          <div
            v-if="homeSidebarOpen"
            class="home-sidebar-backdrop"
            @click="homeSidebarOpen = false"
          />
        </Transition>
        <Transition name="home-slide" @after-enter="onSidebarEnter">
          <aside
            v-if="homeSidebarOpen"
            ref="sidebarRef"
            class="home-sidebar"
            tabindex="-1"
            @click.stop
          >
            <div class="home-sidebar-header">
              <a href="/" class="home-sidebar-logo">
                <img
                  v-if="logoSrc"
                  :src="logoSrc"
                  class="home-sidebar-logo-img"
                  alt="Logo"
                />
                <span>{{ theme.siteTitle ?? site.title }}</span>
              </a>
            </div>
            <nav id="WotakuSidebarNav" class="home-sidebar-nav">
              <WotakuSidebarGroup :items="homeSidebarGroups" />
              <SidebarCard />
            </nav>
          </aside>
        </Transition>
      </template>
    </template>
    <template #doc-before>
      <!-- Breadcrumb Navigation -->
      <nav
        v-if="breadcrumbs.length > 0"
        class="breadcrumb mb-6 text-sm text-text-2"
        aria-label="Breadcrumb"
      >
        <ol class="flex flex-wrap items-center gap-2">
          <li>
            <a href="/" class="hover:text-primary transition-colors">
              <span class="i-hugeicons:home-01"></span>
            </a>
          </li>
          <li
            v-for="(crumb, index) in breadcrumbs"
            :key="crumb.link || index"
            class="flex items-center gap-2"
          >
            <span class="i-hugeicons:chevron-right text-text-3 flex-shrink-0"></span>
            <span
              v-if="index === breadcrumbs.length - 1"
              v-html="crumb.text"
              class="font-medium text-text-1 break-words"
            ></span>
            <a
              v-else
              :href="crumb.link"
              v-html="crumb.text"
              class="hover:text-primary transition-colors break-words"
            ></a>
          </li>
        </ol>
      </nav>
    </template>
    <template #not-found>
      <NotFoundComponent />
    </template>
    <template #sidebar-nav-after>
      <SidebarCard />
    </template>
    <template #nav-bar-content-after>
      <NavActions v-if="showNavbarActions" />
    </template>
    <template #layout-bottom>
      <SiteFooter />
    </template>

    <template #nav-bar-title-before>
      <span
        v-if="isHome"
        class="home-menu-btn"
        role="button"
        tabindex="0"
        aria-label="Menu"
        @click.prevent.stop="homeSidebarOpen = !homeSidebarOpen"
        @keydown.enter.prevent.stop="homeSidebarOpen = !homeSidebarOpen"
      >
        <span class="wotaku-icon-align-left home-menu-icon" />
      </span>
    </template>
  </Layout>
  <UpdateToast />
  <CopyToast />
</template>
