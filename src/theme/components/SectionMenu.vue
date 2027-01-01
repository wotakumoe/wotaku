<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core'
import { hostname } from '../../shared/constants'
import { useRoute, withBase } from '@/theme/shared/client'
import {
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuItemIndicator,
  ContextMenuLabel,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from 'reka-ui'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useBookmarks } from '../composables/use-bookmarks'
import { getCollapsibleTargets } from '../shared/collapsible-index'
import { showCopyToast } from '../shared/copy-toast'
import { writeClipboard } from '../shared/clipboard'
import { type ShareUrlOptions, buildPathUrl, parseAnchorList } from '../shared/url-state'
import { selectedTableRowKey } from '../shared/table-nav'
import { selectedListItemKey } from '../shared/list-nav'
import MobileSheet from './MobileSheet.vue'

const props = withDefaults(
  defineProps<{
    heading?: string
  }>(),
  {
    heading: undefined
  }
)

const emit = defineEmits<{
  feedback: [trigger: HTMLElement | null]
}>()

interface ShareItem {
  id: string
  label: string
  url: string
  subsection?: string
  sectionDirect?: boolean
  kind?: 'collapsible'
}

interface TabGroup {
  key: string
  label?: string
  sectionDirect?: boolean
  items: ShareItem[]
}

interface ShareRowItem {
  id: string
  label: string
  url: string
}

interface ShareRowLocation {
  id: string
  label: string
  kind: 'tabs' | 'collapsible' | 'table' | 'list'
  group?: string
  items: ShareRowItem[]
}

interface ShareRowGroup {
  key: string
  label?: string
  items: ShareRowLocation[]
}

const route = useRoute()
const { enabled: bookmarksEnabled, isBookmarked, toggle: toggleBookmark } = useBookmarks()

const open = ref(false)
const prewarmed = ref(false)
const activeSubmenu = ref<
  'subsection' | 'tabs' | 'collapsibles' | 'rows' | 'lists' | null
>(null)
const activeRowLocation = ref<string | null>(null)
const activeListLocation = ref<string | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const submenuTrigger = ref<HTMLElement | null>(null)
const rowSubmenuTrigger = ref<HTMLElement | null>(null)
const listSubmenuTrigger = ref<HTMLElement | null>(null)
const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 959px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)
const currentAnchor = ref('')
const currentTitle = ref('')
const currentPath = ref('')
const tabItems = ref<ShareItem[]>([])
const domCollapsibleItems = ref<ShareItem[]>([])
const sectionTabAnchors = ref<Set<string>>(new Set())
const subsectionItems = ref<ShareItem[]>([])
const rowLocations = ref<ShareRowLocation[]>([])
const listLocations = ref<ShareRowLocation[]>([])

const collapsibleItems = computed<ShareItem[]>(() => {
  const items = [...domCollapsibleItems.value]
  const seenUrls = new Set(items.map((item) => item.url))

  for (const target of getCollapsibleTargets(route.path)) {
    if (!target.tabs?.length || !sectionTabAnchors.value.has(target.tabs[0])) continue

    const url = buildShareUrl({
      tabs: target.tabs,
      collapsibles: target.path?.length ? target.path : [target.anchor]
    })

    if (seenUrls.has(url)) continue
    seenUrls.add(url)
    items.push({
      id: `collapsible-index-${target.pageId}-${target.anchor}-${target.tabs.join('-')}`,
      label: target.label || target.anchor,
      kind: 'collapsible',
      subsection: target.tabLabel || target.tabs[target.tabs.length - 1],
      url
    })
  }

  return items
})

function groupShareItems(items: ShareItem[]) {
  const groups: TabGroup[] = []

  for (const item of items) {
    const label = item.subsection?.trim() || undefined
    const sectionDirect = Boolean(item.sectionDirect)
    const last = groups[groups.length - 1]

    if (last && last.label === label && last.sectionDirect === sectionDirect) {
      last.items.push(item)
    } else {
      groups.push({
        key: `${groups.length}-${label ?? 'items'}-${sectionDirect ? 'section' : 'item'}`,
        label,
        sectionDirect,
        items: [item]
      })
    }
  }

  return groups
}

const tabGroups = computed(() => groupShareItems(tabItems.value))
const collapsibleGroups = computed(() =>
  groupShareItems([
    ...collapsibleItems.value.filter((item) => item.sectionDirect),
    ...collapsibleItems.value.filter((item) => !item.sectionDirect)
  ])
)

function groupRowLocations(items: ShareRowLocation[]) {
  const groups: ShareRowGroup[] = []

  for (const item of items) {
    const label = item.group?.trim() || undefined
    const last = groups[groups.length - 1]

    if (last && last.label === label) {
      last.items.push(item)
    } else {
      groups.push({
        key: `${groups.length}-${label ?? 'locations'}`,
        label,
        items: [item]
      })
    }
  }

  return groups
}

const rowLocationGroups = computed(() => groupRowLocations(rowLocations.value))
const singleRowLocation = computed(() =>
  rowLocations.value.length === 1 ? rowLocations.value[0]! : null
)
const listLocationGroups = computed(() => groupRowLocations(listLocations.value))
const singleListLocation = computed(() =>
  listLocations.value.length === 1 ? listLocations.value[0]! : null
)

const triggerLabel = computed(() =>
  props.heading ? `Section actions for ${props.heading}` : 'Section actions'
)

const shareSectionLabel = computed(() => `Share ${currentTitle.value || 'section'}`)
const bookmarkSectionLabel = computed(
  () => `Bookmark ${currentTitle.value || 'this section'}`
)
const mobileMenuTitle = computed(
  () => currentTitle.value || props.heading || 'Section actions'
)

const contentPosition = {
  side: 'bottom',
  sideOffset: 6,
  align: 'start',
  collisionPadding: 8
} as const

// Extra gap past the menu's border and padding.
const subContentPosition = {
  sideOffset: 14,
  collisionPadding: 8
} as const

function normalizeText(value: string) {
  return value
    .replace(/\u200b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function headingText(heading: HTMLElement) {
  const clone = heading.cloneNode(true) as HTMLElement
  clone
    .querySelectorAll('.header-anchor, .feedback-wrap, button, [data-section-menu]')
    .forEach((node) => node.remove())
  return normalizeText(clone.textContent ?? '')
}

function isGeneratedHeading(heading: Element) {
  return (
    heading.classList.contains('tab-search-heading') ||
    heading.classList.contains('collapsible-search-heading') ||
    heading.classList.contains('ignore-header')
  )
}

function isVisible(element: HTMLElement) {
  if (element.closest('[hidden], details:not([open])')) return false
  if (typeof element.checkVisibility !== 'function') return true
  return element.checkVisibility({
    contentVisibilityAuto: true,
    visibilityProperty: true
  })
}

function getSectionElements(heading: HTMLHeadingElement) {
  const elements: HTMLElement[] = []
  let sibling = heading.nextElementSibling

  while (sibling) {
    if (sibling instanceof HTMLElement) {
      if (/^H[12]$/.test(sibling.tagName) && !isGeneratedHeading(sibling)) break
      if (!isGeneratedHeading(sibling)) elements.push(sibling)
    }
    sibling = sibling.nextElementSibling
  }

  return elements
}

function getSelectedTabAnchor(group: HTMLElement) {
  return (
    group.querySelector<HTMLButtonElement>(
      ':scope > .plugin-tabs--tab-list > .plugin-tabs--tab[role="tab"][aria-selected="true"][data-tab-anchor]'
    )?.dataset.tabAnchor ?? ''
  )
}

function getTabPathForGroup(group: HTMLElement) {
  const groups: HTMLElement[] = []
  let current: HTMLElement | null = group

  while (current) {
    groups.unshift(current)
    const parentPanel = current.parentElement?.closest<HTMLElement>(
      '.plugin-tabs--content[data-tab-anchor]'
    )
    current = parentPanel?.closest<HTMLElement>('.plugin-tabs') ?? null
  }

  return groups.map((item) => getSelectedTabAnchor(item)).filter(Boolean)
}

function getEnclosingTabPath(element: HTMLElement) {
  const panel = element.closest<HTMLElement>('.plugin-tabs--content[data-tab-anchor]')
  if (!panel) return []
  const group = panel.closest<HTMLElement>('.plugin-tabs')
  return group ? getTabPathForGroup(group) : []
}

function getPanelTabLabel(panel: HTMLElement) {
  const anchor = panel.dataset.tabAnchor ?? ''
  const group = panel.closest<HTMLElement>('.plugin-tabs')
  const button = anchor
    ? group?.querySelector<HTMLButtonElement>(
        `:scope > .plugin-tabs--tab-list > .plugin-tabs--tab[role="tab"][data-tab-anchor="${CSS.escape(anchor)}"]`
      )
    : undefined

  return normalizeText(button?.textContent ?? '') || anchor || undefined
}

function getPanelTabPath(element: HTMLElement) {
  const anchors: string[] = []
  let panel = element.closest<HTMLElement>('.plugin-tabs--content[data-tab-anchor]')

  while (panel) {
    const anchor = panel.dataset.tabAnchor
    if (anchor) anchors.unshift(anchor)
    panel =
      panel.parentElement?.closest<HTMLElement>(
        '.plugin-tabs--content[data-tab-anchor]'
      ) ?? null
  }

  return anchors
}

function getCollapsibleLabel(details: HTMLElement, anchor: string) {
  const title = details.querySelector<HTMLElement>(':scope > summary .collapsible-title')
  return normalizeText(title?.textContent ?? '') || anchor
}

function collectDomCollapsibles(sectionElements: HTMLElement[], sectionTitle: string) {
  const items: ShareItem[] = []
  const headings = collectTabSubsectionHeadings(sectionElements)
  const seen = new Set<HTMLElement>()

  for (const root of sectionElements) {
    const collapsibles = root.matches('details[data-collapsible-anchor]')
      ? [root, ...root.querySelectorAll<HTMLElement>('details[data-collapsible-anchor]')]
      : [...root.querySelectorAll<HTMLElement>('details[data-collapsible-anchor]')]

    for (const details of collapsibles) {
      if (seen.has(details)) continue
      seen.add(details)

      const anchor = details.dataset.collapsibleAnchor
      if (!anchor) continue

      const panel = details.closest<HTMLElement>('.plugin-tabs--content[data-tab-anchor]')
      const tabs = getPanelTabPath(details)
      const headingSubsection = panel
        ? getPanelTabLabel(panel)
        : getTabSubsectionLabel(headings, details)
      const sectionDirect = !panel && !headingSubsection
      const subsection =
        headingSubsection || (sectionDirect ? sectionTitle || undefined : undefined)

      items.push({
        id: `collapsible-${anchor}`,
        label: getCollapsibleLabel(details, anchor),
        kind: 'collapsible',
        subsection,
        sectionDirect,
        url: buildShareUrl({
          tabs,
          collapsibles: getAncestorCollapsiblePath(details)
        })
      })
    }
  }

  return items
}

function collectSectionTabAnchors(sectionElements: HTMLElement[]) {
  const anchors = new Set<string>()

  for (const root of sectionElements) {
    const groups = root.matches('.plugin-tabs')
      ? [root, ...root.querySelectorAll<HTMLElement>('.plugin-tabs')]
      : [...root.querySelectorAll<HTMLElement>('.plugin-tabs')]

    for (const group of groups) {
      group
        .querySelectorAll<HTMLButtonElement>(
          ':scope > .plugin-tabs--tab-list > .plugin-tabs--tab[data-tab-anchor]'
        )
        .forEach((button) => {
          const anchor = button.dataset.tabAnchor
          if (anchor) anchors.add(anchor)
        })
    }
  }

  return anchors
}

function collectSectionCollapsibleAnchors(sectionElements: HTMLElement[]) {
  const anchors = new Set<string>()

  for (const root of sectionElements) {
    const details = root.matches('details[data-collapsible-anchor]')
      ? [root, ...root.querySelectorAll<HTMLElement>('details[data-collapsible-anchor]')]
      : [...root.querySelectorAll<HTMLElement>('details[data-collapsible-anchor]')]

    for (const item of details) {
      const anchor = item.dataset.collapsibleAnchor
      if (anchor) anchors.add(anchor)
    }
  }

  return anchors
}

function collectSectionRowKeys(sectionElements: HTMLElement[]) {
  const keys = new Set<string>()

  for (const root of sectionElements) {
    const rows = root.matches('[data-row-key]')
      ? [root, ...root.querySelectorAll<HTMLElement>('[data-row-key]')]
      : [...root.querySelectorAll<HTMLElement>('[data-row-key]')]

    for (const row of rows) {
      const key = row.dataset.rowKey
      if (key) keys.add(key)
    }
  }

  return keys
}

function collectRowLocations(sectionElements: HTMLElement[], sectionTitle: string) {
  const targets = route.data?.tableTargets ?? {}
  const allowedTabs = collectSectionTabAnchors(sectionElements)
  const allowedCollapsibles = collectSectionCollapsibleAnchors(sectionElements)
  const domRowKeys = collectSectionRowKeys(sectionElements)
  const locations = new Map<string, ShareRowLocation>()

  for (const [rowKey, target] of Object.entries(targets)) {
    if (!target) continue

    const tabs = target.tabPath ?? []
    const collapsibles = target.collapsiblePath ?? []
    let inSection = false

    if (tabs.length) {
      inSection = allowedTabs.has(tabs[0]!)
    } else if (collapsibles.length) {
      inSection = allowedCollapsibles.has(collapsibles[0]!)
    } else {
      inSection = domRowKeys.has(rowKey)
    }

    if (!inSection) continue

    const locationKey = `${tabs.join('\u0000')}|${collapsibles.join('\u0000')}`
    let location = locations.get(locationKey)

    if (!location) {
      const tabLabels = (target.tabLabels?.length ? target.tabLabels : tabs).filter(
        Boolean
      )
      const collapsibleLabels = (
        target.collapsibleLabels?.length ? target.collapsibleLabels : collapsibles
      ).filter(Boolean)
      let label: string
      let group: string | undefined
      let kind: ShareRowLocation['kind']

      if (collapsibles.length) {
        label = collapsibleLabels.join(' / ') || collapsibles.join(' / ')
        kind = 'collapsible'
        if (tabs.length) group = tabLabels.join(' / ') || tabs.join(' / ')
      } else if (tabs.length) {
        label = tabLabels.join(' / ') || tabs.join(' / ')
        kind = 'tabs'
      } else {
        label = sectionTitle || 'Table'
        kind = 'table'
      }

      location = {
        id: `row-location-${locations.size}`,
        label,
        kind,
        ...(group ? { group } : {}),
        items: []
      }
      locations.set(locationKey, location)
    }

    location.items.push({
      id: rowKey,
      label: target.rowTitle || rowKey,
      url: buildShareUrl({
        ...(tabs.length ? { tabs } : {}),
        ...(collapsibles.length ? { collapsibles } : {}),
        ...(target.moreAnchor ? { more: [target.moreAnchor] } : {}),
        row: rowKey
      })
    })
  }

  return [...locations.values()]
}

function collectSectionListKeys(sectionElements: HTMLElement[]) {
  const keys = new Set<string>()

  for (const root of sectionElements) {
    const items = root.matches('li[data-list-key]')
      ? [root, ...root.querySelectorAll<HTMLElement>('li[data-list-key]')]
      : [...root.querySelectorAll<HTMLElement>('li[data-list-key]')]

    for (const item of items) {
      const key = item.dataset.listKey
      if (key) keys.add(key)
    }
  }

  return keys
}

function collectListLocations(sectionElements: HTMLElement[], sectionTitle: string) {
  const targets = route.data?.listTargets ?? {}
  const allowedTabs = collectSectionTabAnchors(sectionElements)
  const allowedCollapsibles = collectSectionCollapsibleAnchors(sectionElements)
  const domListKeys = collectSectionListKeys(sectionElements)
  const locations = new Map<string, ShareRowLocation>()

  for (const [listKey, target] of Object.entries(targets)) {
    if (!target) continue

    const tabs = target.tabPath ?? []
    const collapsibles = target.collapsiblePath ?? []
    let inSection = false

    if (tabs.length) {
      inSection = allowedTabs.has(tabs[0]!)
    } else if (collapsibles.length) {
      inSection = allowedCollapsibles.has(collapsibles[0]!)
    } else {
      inSection = domListKeys.has(listKey)
    }

    if (!inSection) continue

    const locationKey = `${tabs.join('\u0000')}|${collapsibles.join('\u0000')}`
    let location = locations.get(locationKey)

    if (!location) {
      const tabLabels = (target.tabLabels?.length ? target.tabLabels : tabs).filter(
        Boolean
      )
      const collapsibleLabels = (
        target.collapsibleLabels?.length ? target.collapsibleLabels : collapsibles
      ).filter(Boolean)
      let label: string
      let group: string | undefined
      let kind: ShareRowLocation['kind']

      if (collapsibles.length) {
        label = collapsibleLabels.join(' / ') || collapsibles.join(' / ')
        kind = 'collapsible'
        if (tabs.length) group = tabLabels.join(' / ') || tabs.join(' / ')
      } else if (tabs.length) {
        label = tabLabels.join(' / ') || tabs.join(' / ')
        kind = 'tabs'
      } else {
        label = sectionTitle || 'List'
        kind = 'list'
      }

      location = {
        id: `list-location-${locations.size}`,
        label,
        kind,
        ...(group ? { group } : {}),
        items: []
      }
      locations.set(locationKey, location)
    }

    location.items.push({
      id: listKey,
      label: target.listItemTitle || listKey,
      url: buildShareUrl({
        ...(tabs.length ? { tabs } : {}),
        ...(collapsibles.length ? { collapsibles } : {}),
        list: listKey
      })
    })
  }

  return [...locations.values()]
}

function getAncestorCollapsiblePath(element: HTMLElement) {
  const anchors: string[] = []
  let current: HTMLElement | null = element

  while (current) {
    const details = current.closest<HTMLElement>('details[data-collapsible-anchor]')
    if (!details) break
    const anchor = details.dataset.collapsibleAnchor
    if (anchor) anchors.unshift(anchor)
    current = details.parentElement
  }

  return anchors
}

function buildShareUrl(options: ShareUrlOptions = {}) {
  const { anchor, ...rest } = options
  const root = typeof window === 'undefined' ? hostname : window.location.origin
  return `${root}${buildPathUrl(withBase(route.path), { ...rest, hash: anchor })}`
}

function getShareTableContext(elements: HTMLElement[]) {
  const rowKey = selectedTableRowKey.value

  if (!rowKey) return {}

  const row = elements
    .map((root) =>
      root.matches<HTMLElement>('[data-row-key]')
        ? root
        : root.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(rowKey)}"]`)
    )
    .find(Boolean)

  if (!row) return {}

  const shell = row.closest<HTMLElement>('.dt-shell')
  const more = parseAnchorList(shell?.dataset.openMore)

  return {
    row: rowKey,
    ...(more.length ? { more } : {})
  }
}

function getShareListContext(elements: HTMLElement[]) {
  const listKey = selectedListItemKey.value

  if (!listKey) return {}

  const item = elements
    .map((root) =>
      root.matches<HTMLElement>('li[data-list-key]')
        ? root
        : root.querySelector<HTMLElement>(`li[data-list-key="${CSS.escape(listKey)}"]`)
    )
    .find(Boolean)

  if (!item) return {}

  return { list: listKey }
}

function collectTabSubsectionHeadings(sectionElements: HTMLElement[]) {
  const headings: HTMLElement[] = []
  const seen = new Set<string>()

  for (const root of sectionElements) {
    const candidates = root.matches('h3')
      ? [root, ...root.querySelectorAll<HTMLElement>('h3')]
      : [...root.querySelectorAll<HTMLElement>('h3')]

    for (const heading of candidates) {
      if (!heading.id || seen.has(heading.id)) continue
      if (isGeneratedHeading(heading) || !isVisible(heading)) continue
      seen.add(heading.id)
      headings.push(heading)
    }
  }

  return headings
}

function getTabSubsectionLabel(headings: HTMLElement[], group: HTMLElement) {
  let label: string | undefined

  for (const heading of headings) {
    if (group.contains(heading)) continue
    if (heading.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING) {
      label = headingText(heading) || heading.id
    }
  }

  return label
}

function collectTabs(sectionElements: HTMLElement[]) {
  const items: ShareItem[] = []
  const headings = collectTabSubsectionHeadings(sectionElements)
  let groupIndex = 0

  for (const root of sectionElements) {
    const groups = root.matches('.plugin-tabs')
      ? [root, ...root.querySelectorAll<HTMLElement>('.plugin-tabs')]
      : [...root.querySelectorAll<HTMLElement>('.plugin-tabs')]

    for (const group of groups) {
      const selectedPath = getTabPathForGroup(group)
      const prefix = selectedPath.slice(0, -1)
      const subsection = getTabSubsectionLabel(headings, group)
      const buttons = group.querySelectorAll<HTMLButtonElement>(
        ':scope > .plugin-tabs--tab-list > .plugin-tabs--tab[role="tab"][data-tab-anchor]'
      )

      buttons.forEach((button, index) => {
        const anchor = button.dataset.tabAnchor
        if (!anchor) return
        const path = [...prefix, anchor]
        const label = normalizeText(button.textContent ?? '') || anchor
        items.push({
          id: `${groupIndex}-${index}`,
          label,
          subsection,
          url: buildShareUrl({ tabs: path })
        })
      })

      groupIndex += 1
    }
  }

  return items
}

function collectSubsections(sectionElements: HTMLElement[]) {
  const items: ShareItem[] = []
  const seen = new Set<string>()

  for (const root of sectionElements) {
    const headings = root.matches('h3')
      ? [root, ...root.querySelectorAll<HTMLElement>('h3')]
      : [...root.querySelectorAll<HTMLElement>('h3')]

    for (const heading of headings) {
      if (!heading.id || seen.has(heading.id)) continue
      if (isGeneratedHeading(heading) || !isVisible(heading)) continue
      seen.add(heading.id)
      items.push({
        id: heading.id,
        label: headingText(heading) || heading.id,
        url: buildShareUrl({
          anchor: heading.id,
          tabs: getEnclosingTabPath(heading),
          collapsibles: getAncestorCollapsiblePath(heading)
        })
      })
    }
  }

  return items
}

function refreshSectionData() {
  const heading = triggerRef.value?.closest<HTMLHeadingElement>('h2') ?? null

  currentPath.value = route.path
  currentAnchor.value = heading?.id ?? ''
  currentTitle.value = heading
    ? headingText(heading) || props.heading || ''
    : (props.heading ?? '')

  if (!heading) {
    tabItems.value = []
    domCollapsibleItems.value = []
    sectionTabAnchors.value = new Set()
    subsectionItems.value = []
    rowLocations.value = []
    listLocations.value = []
    return
  }

  const sectionElements = getSectionElements(heading)
  tabItems.value = collectTabs(sectionElements)
  domCollapsibleItems.value = collectDomCollapsibles(sectionElements, currentTitle.value)
  sectionTabAnchors.value = collectSectionTabAnchors(sectionElements)
  subsectionItems.value = collectSubsections(sectionElements)
  rowLocations.value = collectRowLocations(sectionElements, currentTitle.value)
  listLocations.value = collectListLocations(sectionElements, currentTitle.value)
}

// Prewarm only while the trigger is visible so hidden menus don't accumulate. Keep
// root menus mounted after prewarm so opening skips portal/Popper setup; submenus
// mount on demand so Reka's modal layer never aria-hides them.
let openBeforePointerDown = false
let cancelPrewarm: (() => void) | undefined
let intersectionObserver: IntersectionObserver | undefined
let triggerVisible = false

function prewarmMenu(refresh = false) {
  prewarmed.value = true
  if (refresh && !open.value) refreshSectionData()
}

function onTriggerVisibility(isVisible: boolean) {
  triggerVisible = isVisible
  if (isVisible) {
    if (!prewarmed.value) prewarmMenu(true)
  } else if (!open.value) {
    prewarmed.value = false
  }
}

onMounted(() => {
  const trigger = triggerRef.value
  if (trigger && typeof IntersectionObserver === 'function') {
    intersectionObserver = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (entry) onTriggerVisibility(entry.isIntersecting)
    })
    intersectionObserver.observe(trigger)
    return
  }

  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => prewarmMenu(true), { timeout: 500 })
    cancelPrewarm = () => window.cancelIdleCallback(id)
  } else {
    const id = window.setTimeout(() => prewarmMenu(true), 100)
    cancelPrewarm = () => window.clearTimeout(id)
  }
})

onBeforeUnmount(() => {
  intersectionObserver?.disconnect()
  cancelPrewarm?.()
})

function onTriggerPointerDown() {
  openBeforePointerDown = open.value
  if (!open.value) prewarmMenu(true)
}

function onTriggerPointerEnter() {
  if (!open.value) prewarmMenu(true)
}

function onTriggerFocus() {
  if (!open.value) prewarmMenu(true)
}

watch(open, (isOpen) => {
  if (isOpen) return
  activeSubmenu.value = null
  activeRowLocation.value = null
  activeListLocation.value = null
  rowSubmenuTrigger.value = null
  listSubmenuTrigger.value = null
  if (!triggerVisible) prewarmed.value = false
})

function setSubmenuOpen(
  key: 'subsection' | 'tabs' | 'collapsibles' | 'rows' | 'lists',
  value: boolean
) {
  if (value) {
    activeSubmenu.value = key
    activeRowLocation.value = null
    activeListLocation.value = null
  } else if (activeSubmenu.value === key) {
    activeSubmenu.value = null
    if (key === 'rows') activeRowLocation.value = null
    if (key === 'lists') activeListLocation.value = null
  }
}

function onSubmenuTriggerPointerDown(
  key: 'subsection' | 'tabs' | 'collapsibles' | 'rows' | 'lists'
) {
  activeSubmenu.value = key
  activeRowLocation.value = null
  activeListLocation.value = null
}

function setRowLocationOpen(locationId: string, value: boolean) {
  if (value) {
    activeRowLocation.value = locationId
  } else if (activeRowLocation.value === locationId) {
    activeRowLocation.value = null
  }
}

function onRowLocationTriggerPointerDown(locationId: string) {
  activeRowLocation.value = locationId
}

function setListLocationOpen(locationId: string, value: boolean) {
  if (value) {
    activeListLocation.value = locationId
  } else if (activeListLocation.value === locationId) {
    activeListLocation.value = null
  }
}

function onListLocationTriggerPointerDown(locationId: string) {
  activeListLocation.value = locationId
}

function onMenuPointerDown(event: PointerEvent) {
  const target = event.target
  if (target instanceof Element && target.closest('[aria-haspopup="menu"]')) return
  activeSubmenu.value = null
  activeRowLocation.value = null
  activeListLocation.value = null
}

function onTriggerClick() {
  const wasOpen = openBeforePointerDown || open.value
  openBeforePointerDown = false

  if (wasOpen) {
    open.value = false
    return
  }

  refreshSectionData()
  prewarmed.value = true
  open.value = true
}

const sectionBookmarked = computed(() =>
  Boolean(
    currentAnchor.value &&
    currentPath.value &&
    isBookmarked(currentAnchor.value, currentPath.value)
  )
)

function onBookmarkUpdate(value: boolean | 'indeterminate') {
  const anchor = currentAnchor.value
  const path = currentPath.value
  if (!anchor || !path || typeof value !== 'boolean') return

  const active = isBookmarked(anchor, path)
  if (active === value) return

  toggleBookmark({
    anchor,
    title: currentTitle.value || anchor,
    path
  })
}

function onFeedbackSelect(event?: Event) {
  if (isMobile.value) {
    // Stack feedback over the open section drawer.
    const target =
      event?.currentTarget instanceof HTMLElement ? event.currentTarget : triggerRef.value
    emit('feedback', target)
    return
  }

  // Close the menu before mounting the sheet outside its aria-hidden tree.
  open.value = false
  void nextTick(() => emit('feedback', triggerRef.value))
}

function openMobileSubmenu(
  key: 'subsection' | 'tabs' | 'collapsibles' | 'rows' | 'lists',
  event: MouseEvent
) {
  submenuTrigger.value =
    event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  activeSubmenu.value = key
  activeRowLocation.value = null
  activeListLocation.value = null
  rowSubmenuTrigger.value = null
  listSubmenuTrigger.value = null
}

function openMobileRowLocation(locationId: string, event: MouseEvent) {
  rowSubmenuTrigger.value =
    event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  activeRowLocation.value = locationId
}

function openMobileListLocation(locationId: string, event: MouseEvent) {
  listSubmenuTrigger.value =
    event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  activeListLocation.value = locationId
}

function closeMobileMenu() {
  activeSubmenu.value = null
  activeRowLocation.value = null
  activeListLocation.value = null
  rowSubmenuTrigger.value = null
  listSubmenuTrigger.value = null
  open.value = false
}

function onMobileSectionShare() {
  copySectionLink()
  closeMobileMenu()
}

function onMobileBookmarkSelect() {
  onBookmarkUpdate(!sectionBookmarked.value)
  closeMobileMenu()
}

function onMobileShareItemSelect(item: ShareItem) {
  copyShareItem(item)
  // Send focus back to the section trigger after both drawers close.
  submenuTrigger.value = triggerRef.value
  closeMobileMenu()
}

function copyUrl(url: string) {
  void writeClipboard(url)
    .then(() => showCopyToast('Link copied to clipboard'))
    .catch(() => {})
}

function copySectionLink() {
  const heading = triggerRef.value?.closest<HTMLHeadingElement>('h2') ?? null
  const sectionElements = heading ? getSectionElements(heading) : []
  const tableContext = heading ? getShareTableContext(sectionElements) : {}
  const listContext = heading ? getShareListContext(sectionElements) : {}

  copyUrl(
    buildShareUrl({
      anchor: currentAnchor.value || undefined,
      ...tableContext,
      ...listContext
    })
  )
}

function copyShareItem(item: ShareItem) {
  copyUrl(item.url)
}
</script>

<template>
  <ContextMenuRoot v-if="!isMobile" v-model:open="open" :unmount-on-hide="!prewarmed">
    <ContextMenuTrigger
      :disabled="true"
      class="section-menu-trigger-wrap"
      data-section-menu
    >
      <button
        ref="triggerRef"
        type="button"
        class="section-menu-trigger"
        :aria-label="triggerLabel"
        aria-haspopup="menu"
        :aria-expanded="open"
        @pointerdown="onTriggerPointerDown"
        @pointerenter="onTriggerPointerEnter"
        @focus="onTriggerFocus"
        @click.stop="onTriggerClick"
        @contextmenu.prevent
      >
        <span
          class="i-hugeicons:ellipsis-vertical section-menu-trigger-icon"
          aria-hidden="true"
        />
      </button>
    </ContextMenuTrigger>

    <ContextMenuPortal>
      <ContextMenuContent
        v-bind="contentPosition"
        class="section-menu-content"
        @pointerdown="onMenuPointerDown"
      >
        <ContextMenuItem class="section-menu-item" @select="onFeedbackSelect">
          <span class="i-hugeicons:mail-01 section-menu-item-icon" aria-hidden="true" />
          <span class="section-menu-label">Share Feedback</span>
        </ContextMenuItem>

        <ContextMenuCheckboxItem
          v-if="bookmarksEnabled"
          :model-value="sectionBookmarked"
          class="section-menu-item"
          @update:model-value="onBookmarkUpdate"
        >
          <span
            class="i-hugeicons:bookmark-01 section-menu-item-icon"
            aria-hidden="true"
          />
          <span class="section-menu-label">{{ bookmarkSectionLabel }}</span>
          <ContextMenuItemIndicator force-mount class="section-menu-check">
            <span class="i-hugeicons:tick-02" aria-hidden="true" />
          </ContextMenuItemIndicator>
        </ContextMenuCheckboxItem>

        <ContextMenuSeparator class="section-menu-separator" />

        <ContextMenuItem class="section-menu-item" @select="copySectionLink">
          <span
            class="i-hugeicons:heading-02 section-menu-item-icon"
            aria-hidden="true"
          />
          <span class="section-menu-label">{{ shareSectionLabel }}</span>
        </ContextMenuItem>

        <ContextMenuSub
          v-if="subsectionItems.length"
          :open="activeSubmenu === 'subsection'"
          @update:open="setSubmenuOpen('subsection', $event)"
        >
          <ContextMenuSubTrigger
            class="section-menu-item"
            @pointerdown="onSubmenuTriggerPointerDown('subsection')"
          >
            <span
              class="i-hugeicons:heading-03 section-menu-item-icon"
              aria-hidden="true"
            />
            <span class="section-menu-label">Share Subsection</span>
            <span
              class="i-hugeicons:chevron-right section-menu-chevron"
              aria-hidden="true"
            />
          </ContextMenuSubTrigger>
          <ContextMenuPortal v-if="activeSubmenu === 'subsection'">
            <ContextMenuSubContent
              v-bind="subContentPosition"
              class="section-menu-content section-menu-subcontent"
            >
              <ContextMenuItem
                v-for="item in subsectionItems"
                :key="item.id"
                class="section-menu-item"
                @select="copyShareItem(item)"
              >
                <span class="section-menu-label">{{ item.label }}</span>
              </ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuPortal>
        </ContextMenuSub>

        <ContextMenuSub
          v-if="tabItems.length"
          :open="activeSubmenu === 'tabs'"
          @update:open="setSubmenuOpen('tabs', $event)"
        >
          <ContextMenuSubTrigger
            class="section-menu-item"
            @pointerdown="onSubmenuTriggerPointerDown('tabs')"
          >
            <span
              class="i-hugeicons:panel-top section-menu-item-icon"
              aria-hidden="true"
            />
            <span class="section-menu-label">Share Tabs</span>
            <span
              class="i-hugeicons:chevron-right section-menu-chevron"
              aria-hidden="true"
            />
          </ContextMenuSubTrigger>
          <ContextMenuPortal v-if="activeSubmenu === 'tabs'">
            <ContextMenuSubContent
              v-bind="subContentPosition"
              class="section-menu-content section-menu-subcontent"
            >
              <template v-for="(group, groupIndex) in tabGroups" :key="group.key">
                <ContextMenuSeparator
                  v-if="!group.label && groupIndex > 0"
                  class="section-menu-separator section-menu-group-divider"
                />
                <ContextMenuLabel v-if="group.label" class="section-menu-group-label">
                  {{ group.label }}
                </ContextMenuLabel>
                <ContextMenuItem
                  v-for="item in group.items"
                  :key="item.id"
                  class="section-menu-item"
                  @select="copyShareItem(item)"
                >
                  <span class="section-menu-label">{{ item.label }}</span>
                </ContextMenuItem>
              </template>
            </ContextMenuSubContent>
          </ContextMenuPortal>
        </ContextMenuSub>

        <ContextMenuSub
          v-if="collapsibleItems.length"
          :open="activeSubmenu === 'collapsibles'"
          @update:open="setSubmenuOpen('collapsibles', $event)"
        >
          <ContextMenuSubTrigger
            class="section-menu-item"
            @pointerdown="onSubmenuTriggerPointerDown('collapsibles')"
          >
            <span
              class="i-hugeicons:square-chevron-right section-menu-item-icon"
              aria-hidden="true"
            />
            <span class="section-menu-label">Share Collapsibles</span>
            <span
              class="i-hugeicons:chevron-right section-menu-chevron"
              aria-hidden="true"
            />
          </ContextMenuSubTrigger>
          <ContextMenuPortal v-if="activeSubmenu === 'collapsibles'">
            <ContextMenuSubContent
              v-bind="subContentPosition"
              class="section-menu-content section-menu-subcontent"
            >
              <template v-for="(group, groupIndex) in collapsibleGroups" :key="group.key">
                <ContextMenuSeparator
                  v-if="!group.label && groupIndex > 0"
                  class="section-menu-separator section-menu-group-divider"
                />
                <ContextMenuLabel v-if="group.label" class="section-menu-group-label">
                  {{ group.label }}
                </ContextMenuLabel>
                <ContextMenuItem
                  v-for="item in group.items"
                  :key="item.id"
                  class="section-menu-item"
                  @select="copyShareItem(item)"
                >
                  <span class="section-menu-label">{{ item.label }}</span>
                </ContextMenuItem>
              </template>
            </ContextMenuSubContent>
          </ContextMenuPortal>
        </ContextMenuSub>

        <ContextMenuSub
          v-if="rowLocations.length"
          :open="activeSubmenu === 'rows'"
          @update:open="setSubmenuOpen('rows', $event)"
        >
          <ContextMenuSubTrigger
            class="section-menu-item"
            @pointerdown="onSubmenuTriggerPointerDown('rows')"
          >
            <span
              class="i-hugeicons:table-properties section-menu-item-icon"
              aria-hidden="true"
            />
            <span class="section-menu-label">Share Row</span>
            <span
              class="i-hugeicons:chevron-right section-menu-chevron"
              aria-hidden="true"
            />
          </ContextMenuSubTrigger>
          <ContextMenuPortal v-if="activeSubmenu === 'rows'">
            <ContextMenuSubContent
              v-bind="subContentPosition"
              class="section-menu-content section-menu-subcontent"
            >
              <template v-if="singleRowLocation">
                <ContextMenuItem
                  v-for="item in singleRowLocation.items"
                  :key="item.id"
                  class="section-menu-item"
                  @select="copyShareItem(item)"
                >
                  <span class="section-menu-label">{{ item.label }}</span>
                </ContextMenuItem>
              </template>
              <template v-else>
                <template
                  v-for="(group, groupIndex) in rowLocationGroups"
                  :key="group.key"
                >
                  <ContextMenuSeparator
                    v-if="!group.label && groupIndex > 0"
                    class="section-menu-separator section-menu-group-divider"
                  />
                  <ContextMenuLabel v-if="group.label" class="section-menu-group-label">
                    {{ group.label }}
                  </ContextMenuLabel>
                  <ContextMenuSub
                    v-for="location in group.items"
                    :key="location.id"
                    :open="activeRowLocation === location.id"
                    @update:open="setRowLocationOpen(location.id, $event)"
                  >
                    <ContextMenuSubTrigger
                      class="section-menu-item"
                      @pointerdown="onRowLocationTriggerPointerDown(location.id)"
                    >
                      <span
                        v-if="location.kind === 'tabs'"
                        class="i-hugeicons:panel-top section-menu-item-icon"
                        aria-hidden="true"
                      />
                      <span
                        v-else-if="location.kind === 'collapsible'"
                        class="i-hugeicons:square-chevron-right section-menu-item-icon"
                        aria-hidden="true"
                      />
                      <span
                        v-else
                        class="i-hugeicons:table-properties section-menu-item-icon"
                        aria-hidden="true"
                      />
                      <span class="section-menu-label">{{ location.label }}</span>
                      <span
                        class="i-hugeicons:chevron-right section-menu-chevron"
                        aria-hidden="true"
                      />
                    </ContextMenuSubTrigger>
                    <ContextMenuPortal v-if="activeRowLocation === location.id">
                      <ContextMenuSubContent
                        v-bind="subContentPosition"
                        class="section-menu-content section-menu-subcontent"
                      >
                        <ContextMenuItem
                          v-for="item in location.items"
                          :key="item.id"
                          class="section-menu-item"
                          @select="copyShareItem(item)"
                        >
                          <span class="section-menu-label">{{ item.label }}</span>
                        </ContextMenuItem>
                      </ContextMenuSubContent>
                    </ContextMenuPortal>
                  </ContextMenuSub>
                </template>
              </template>
            </ContextMenuSubContent>
          </ContextMenuPortal>
        </ContextMenuSub>

        <ContextMenuSub
          v-if="listLocations.length"
          :open="activeSubmenu === 'lists'"
          @update:open="setSubmenuOpen('lists', $event)"
        >
          <ContextMenuSubTrigger
            class="section-menu-item"
            @pointerdown="onSubmenuTriggerPointerDown('lists')"
          >
            <span class="i-hugeicons:list section-menu-item-icon" aria-hidden="true" />
            <span class="section-menu-label">Share List Item</span>
            <span
              class="i-hugeicons:chevron-right section-menu-chevron"
              aria-hidden="true"
            />
          </ContextMenuSubTrigger>
          <ContextMenuPortal v-if="activeSubmenu === 'lists'">
            <ContextMenuSubContent
              v-bind="subContentPosition"
              class="section-menu-content section-menu-subcontent"
            >
              <template v-if="singleListLocation">
                <ContextMenuItem
                  v-for="item in singleListLocation.items"
                  :key="item.id"
                  class="section-menu-item"
                  @select="copyShareItem(item)"
                >
                  <span class="section-menu-label">{{ item.label }}</span>
                </ContextMenuItem>
              </template>
              <template v-else>
                <template
                  v-for="(group, groupIndex) in listLocationGroups"
                  :key="group.key"
                >
                  <ContextMenuSeparator
                    v-if="!group.label && groupIndex > 0"
                    class="section-menu-separator section-menu-group-divider"
                  />
                  <ContextMenuLabel v-if="group.label" class="section-menu-group-label">
                    {{ group.label }}
                  </ContextMenuLabel>
                  <ContextMenuSub
                    v-for="location in group.items"
                    :key="location.id"
                    :open="activeListLocation === location.id"
                    @update:open="setListLocationOpen(location.id, $event)"
                  >
                    <ContextMenuSubTrigger
                      class="section-menu-item"
                      @pointerdown="onListLocationTriggerPointerDown(location.id)"
                    >
                      <span
                        v-if="location.kind === 'tabs'"
                        class="i-hugeicons:panel-top section-menu-item-icon"
                        aria-hidden="true"
                      />
                      <span
                        v-else-if="location.kind === 'collapsible'"
                        class="i-hugeicons:square-chevron-right section-menu-item-icon"
                        aria-hidden="true"
                      />
                      <span
                        v-else
                        class="i-hugeicons:list section-menu-item-icon"
                        aria-hidden="true"
                      />
                      <span class="section-menu-label">{{ location.label }}</span>
                      <span
                        class="i-hugeicons:chevron-right section-menu-chevron"
                        aria-hidden="true"
                      />
                    </ContextMenuSubTrigger>
                    <ContextMenuPortal v-if="activeListLocation === location.id">
                      <ContextMenuSubContent
                        v-bind="subContentPosition"
                        class="section-menu-content section-menu-subcontent"
                      >
                        <ContextMenuItem
                          v-for="item in location.items"
                          :key="item.id"
                          class="section-menu-item"
                          @select="copyShareItem(item)"
                        >
                          <span class="section-menu-label">{{ item.label }}</span>
                        </ContextMenuItem>
                      </ContextMenuSubContent>
                    </ContextMenuPortal>
                  </ContextMenuSub>
                </template>
              </template>
            </ContextMenuSubContent>
          </ContextMenuPortal>
        </ContextMenuSub>
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>

  <template v-else>
    <div class="section-menu-trigger-wrap" data-section-menu>
      <button
        ref="triggerRef"
        type="button"
        class="section-menu-trigger"
        :aria-label="triggerLabel"
        aria-haspopup="dialog"
        :aria-expanded="open"
        @pointerdown="onTriggerPointerDown"
        @pointerenter="onTriggerPointerEnter"
        @focus="onTriggerFocus"
        @click.stop="onTriggerClick"
        @contextmenu.prevent
      >
        <span
          class="i-hugeicons:ellipsis-vertical section-menu-trigger-icon"
          aria-hidden="true"
        />
      </button>
    </div>

    <MobileSheet
      :open="open"
      :title="mobileMenuTitle"
      :return-focus="triggerRef"
      fit-content
      :initial-snap-point="0.85"
      body-class="section-menu-sheet-body"
      @update:open="open = $event"
    >
      <div class="section-menu-sheet-list">
        <button type="button" class="section-menu-item" @click="onFeedbackSelect($event)">
          <span class="i-hugeicons:mail-01 section-menu-item-icon" aria-hidden="true" />
          <span class="section-menu-label">Share Feedback</span>
        </button>

        <button
          v-if="bookmarksEnabled"
          type="button"
          class="section-menu-item"
          :aria-pressed="sectionBookmarked"
          @click="onMobileBookmarkSelect"
        >
          <span
            class="i-hugeicons:bookmark-01 section-menu-item-icon"
            aria-hidden="true"
          />
          <span class="section-menu-label">{{ bookmarkSectionLabel }}</span>
          <span
            class="section-menu-check"
            :data-state="sectionBookmarked ? 'checked' : 'unchecked'"
          >
            <span class="i-hugeicons:tick-02" aria-hidden="true" />
          </span>
        </button>

        <div class="section-menu-separator" role="separator" />

        <button type="button" class="section-menu-item" @click="onMobileSectionShare">
          <span
            class="i-hugeicons:heading-02 section-menu-item-icon"
            aria-hidden="true"
          />
          <span class="section-menu-label">{{ shareSectionLabel }}</span>
        </button>

        <button
          v-if="subsectionItems.length"
          type="button"
          class="section-menu-item"
          aria-haspopup="dialog"
          :aria-expanded="activeSubmenu === 'subsection'"
          @click="openMobileSubmenu('subsection', $event)"
        >
          <span
            class="i-hugeicons:heading-03 section-menu-item-icon"
            aria-hidden="true"
          />
          <span class="section-menu-label">Share Subsection</span>
          <span
            class="i-hugeicons:chevron-right section-menu-chevron"
            aria-hidden="true"
          />
        </button>

        <button
          v-if="tabItems.length"
          type="button"
          class="section-menu-item"
          aria-haspopup="dialog"
          :aria-expanded="activeSubmenu === 'tabs'"
          @click="openMobileSubmenu('tabs', $event)"
        >
          <span class="i-hugeicons:panel-top section-menu-item-icon" aria-hidden="true" />
          <span class="section-menu-label">Share Tabs</span>
          <span
            class="i-hugeicons:chevron-right section-menu-chevron"
            aria-hidden="true"
          />
        </button>

        <button
          v-if="collapsibleItems.length"
          type="button"
          class="section-menu-item"
          aria-haspopup="dialog"
          :aria-expanded="activeSubmenu === 'collapsibles'"
          @click="openMobileSubmenu('collapsibles', $event)"
        >
          <span
            class="i-hugeicons:square-chevron-right section-menu-item-icon"
            aria-hidden="true"
          />
          <span class="section-menu-label">Share Collapsibles</span>
          <span
            class="i-hugeicons:chevron-right section-menu-chevron"
            aria-hidden="true"
          />
        </button>

        <button
          v-if="rowLocations.length"
          type="button"
          class="section-menu-item"
          aria-haspopup="dialog"
          :aria-expanded="activeSubmenu === 'rows'"
          @click="openMobileSubmenu('rows', $event)"
        >
          <span
            class="i-hugeicons:table-properties section-menu-item-icon"
            aria-hidden="true"
          />
          <span class="section-menu-label">Share Row</span>
          <span
            class="i-hugeicons:chevron-right section-menu-chevron"
            aria-hidden="true"
          />
        </button>

        <button
          v-if="listLocations.length"
          type="button"
          class="section-menu-item"
          aria-haspopup="dialog"
          :aria-expanded="activeSubmenu === 'lists'"
          @click="openMobileSubmenu('lists', $event)"
        >
          <span class="i-hugeicons:list section-menu-item-icon" aria-hidden="true" />
          <span class="section-menu-label">Share List Item</span>
          <span
            class="i-hugeicons:chevron-right section-menu-chevron"
            aria-hidden="true"
          />
        </button>
      </div>
    </MobileSheet>

    <MobileSheet
      v-if="subsectionItems.length"
      :open="activeSubmenu === 'subsection'"
      title="Share Subsection"
      :return-focus="submenuTrigger"
      fit-content
      :initial-snap-point="0.85"
      body-class="section-menu-sheet-body"
      @update:open="setSubmenuOpen('subsection', $event)"
    >
      <div class="section-menu-sheet-list">
        <button
          v-for="item in subsectionItems"
          :key="item.id"
          type="button"
          class="section-menu-item"
          @click="onMobileShareItemSelect(item)"
        >
          <span class="section-menu-label">{{ item.label }}</span>
        </button>
      </div>
    </MobileSheet>

    <MobileSheet
      v-if="tabItems.length"
      :open="activeSubmenu === 'tabs'"
      title="Share Tabs"
      :return-focus="submenuTrigger"
      fit-content
      :initial-snap-point="0.85"
      body-class="section-menu-sheet-body"
      @update:open="setSubmenuOpen('tabs', $event)"
    >
      <div class="section-menu-sheet-list">
        <template v-for="(group, groupIndex) in tabGroups" :key="group.key">
          <div
            v-if="!group.label && groupIndex > 0"
            class="section-menu-separator section-menu-group-divider"
            role="separator"
          />
          <div v-if="group.label" class="section-menu-group-label">
            {{ group.label }}
          </div>
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="section-menu-item"
            @click="onMobileShareItemSelect(item)"
          >
            <span class="section-menu-label">{{ item.label }}</span>
          </button>
        </template>
      </div>
    </MobileSheet>

    <MobileSheet
      v-if="collapsibleItems.length"
      :open="activeSubmenu === 'collapsibles'"
      title="Share Collapsibles"
      :return-focus="submenuTrigger"
      fit-content
      :initial-snap-point="0.85"
      body-class="section-menu-sheet-body"
      @update:open="setSubmenuOpen('collapsibles', $event)"
    >
      <div class="section-menu-sheet-list">
        <template v-for="(group, groupIndex) in collapsibleGroups" :key="group.key">
          <div
            v-if="!group.label && groupIndex > 0"
            class="section-menu-separator section-menu-group-divider"
            role="separator"
          />
          <div v-if="group.label" class="section-menu-group-label">
            {{ group.label }}
          </div>
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="section-menu-item"
            @click="onMobileShareItemSelect(item)"
          >
            <span class="section-menu-label">{{ item.label }}</span>
          </button>
        </template>
      </div>
    </MobileSheet>

    <MobileSheet
      v-if="rowLocations.length"
      :open="activeSubmenu === 'rows'"
      title="Share Row"
      :return-focus="submenuTrigger"
      fit-content
      :initial-snap-point="0.85"
      body-class="section-menu-sheet-body"
      @update:open="setSubmenuOpen('rows', $event)"
    >
      <div class="section-menu-sheet-list">
        <template v-if="singleRowLocation">
          <button
            v-for="item in singleRowLocation.items"
            :key="item.id"
            type="button"
            class="section-menu-item"
            @click="onMobileShareItemSelect(item)"
          >
            <span class="section-menu-label">{{ item.label }}</span>
          </button>
        </template>
        <template v-else>
          <template v-for="(group, groupIndex) in rowLocationGroups" :key="group.key">
            <div
              v-if="!group.label && groupIndex > 0"
              class="section-menu-separator section-menu-group-divider"
              role="separator"
            />
            <div v-if="group.label" class="section-menu-group-label">
              {{ group.label }}
            </div>
            <button
              v-for="location in group.items"
              :key="location.id"
              type="button"
              class="section-menu-item"
              aria-haspopup="dialog"
              :aria-expanded="activeRowLocation === location.id"
              @click="openMobileRowLocation(location.id, $event)"
            >
              <span
                v-if="location.kind === 'tabs'"
                class="i-hugeicons:panel-top section-menu-item-icon"
                aria-hidden="true"
              />
              <span
                v-else-if="location.kind === 'collapsible'"
                class="i-hugeicons:square-chevron-right section-menu-item-icon"
                aria-hidden="true"
              />
              <span
                v-else
                class="i-hugeicons:table-properties section-menu-item-icon"
                aria-hidden="true"
              />
              <span class="section-menu-label">{{ location.label }}</span>
              <span
                class="i-hugeicons:chevron-right section-menu-chevron"
                aria-hidden="true"
              />
            </button>
          </template>
        </template>
      </div>
    </MobileSheet>

    <MobileSheet
      v-if="listLocations.length"
      :open="activeSubmenu === 'lists'"
      title="Share List Item"
      :return-focus="submenuTrigger"
      fit-content
      :initial-snap-point="0.85"
      body-class="section-menu-sheet-body"
      @update:open="setSubmenuOpen('lists', $event)"
    >
      <div class="section-menu-sheet-list">
        <template v-if="singleListLocation">
          <button
            v-for="item in singleListLocation.items"
            :key="item.id"
            type="button"
            class="section-menu-item"
            @click="onMobileShareItemSelect(item)"
          >
            <span class="section-menu-label">{{ item.label }}</span>
          </button>
        </template>
        <template v-else>
          <template v-for="(group, groupIndex) in listLocationGroups" :key="group.key">
            <div
              v-if="!group.label && groupIndex > 0"
              class="section-menu-separator section-menu-group-divider"
              role="separator"
            />
            <div v-if="group.label" class="section-menu-group-label">
              {{ group.label }}
            </div>
            <button
              v-for="location in group.items"
              :key="location.id"
              type="button"
              class="section-menu-item"
              aria-haspopup="dialog"
              :aria-expanded="activeListLocation === location.id"
              @click="openMobileListLocation(location.id, $event)"
            >
              <span
                v-if="location.kind === 'tabs'"
                class="i-hugeicons:panel-top section-menu-item-icon"
                aria-hidden="true"
              />
              <span
                v-else-if="location.kind === 'collapsible'"
                class="i-hugeicons:square-chevron-right section-menu-item-icon"
                aria-hidden="true"
              />
              <span
                v-else
                class="i-hugeicons:list section-menu-item-icon"
                aria-hidden="true"
              />
              <span class="section-menu-label">{{ location.label }}</span>
              <span
                class="i-hugeicons:chevron-right section-menu-chevron"
                aria-hidden="true"
              />
            </button>
          </template>
        </template>
      </div>
    </MobileSheet>

    <template v-if="!singleRowLocation">
      <MobileSheet
        v-for="location in rowLocations"
        :key="location.id"
        :open="activeSubmenu === 'rows' && activeRowLocation === location.id"
        :title="location.label"
        :return-focus="rowSubmenuTrigger"
        fit-content
        :initial-snap-point="0.85"
        body-class="section-menu-sheet-body"
        @update:open="setRowLocationOpen(location.id, $event)"
      >
        <div class="section-menu-sheet-list">
          <button
            v-for="item in location.items"
            :key="item.id"
            type="button"
            class="section-menu-item"
            @click="onMobileShareItemSelect(item)"
          >
            <span class="section-menu-label">{{ item.label }}</span>
          </button>
        </div>
      </MobileSheet>
    </template>

    <template v-if="!singleListLocation">
      <MobileSheet
        v-for="location in listLocations"
        :key="location.id"
        :open="activeSubmenu === 'lists' && activeListLocation === location.id"
        :title="location.label"
        :return-focus="listSubmenuTrigger"
        fit-content
        :initial-snap-point="0.85"
        body-class="section-menu-sheet-body"
        @update:open="setListLocationOpen(location.id, $event)"
      >
        <div class="section-menu-sheet-list">
          <button
            v-for="item in location.items"
            :key="item.id"
            type="button"
            class="section-menu-item"
            @click="onMobileShareItemSelect(item)"
          >
            <span class="section-menu-label">{{ item.label }}</span>
          </button>
        </div>
      </MobileSheet>
    </template>
  </template>
</template>

<style>
.tab-search-heading .section-menu-trigger-wrap,
.collapsible-search-heading .section-menu-trigger-wrap,
.ignore-header .section-menu-trigger-wrap {
  display: none;
}

.section-menu-trigger-wrap {
  display: inline-flex;
  vertical-align: middle;
}

.section-menu-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  margin-left: -0.25em;
  padding: 0;
  vertical-align: middle;
  border: 0;
  border-radius: 0;
  background-color: transparent;
  color: var(--wotaku-c-text-2);
  cursor: pointer;
  transition: color 0.2s;
}

.section-menu-trigger:hover,
.section-menu-trigger[aria-expanded='true'],
.section-menu-trigger:focus-visible {
  color: var(--wotaku-c-brand-1);
}

.section-menu-trigger:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
  border-radius: 4px;
}

.section-menu-trigger .section-menu-trigger-icon {
  flex: none;
  width: 26px;
  height: 26px;
  min-width: 26px;
  min-height: 26px;
  pointer-events: none;
}

.section-menu-content {
  z-index: 9000;
  min-width: 220px;
  max-width: min(320px, calc(100vw - 16px));
  max-height: min(420px, var(--reka-context-menu-content-available-height, 70vh));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px;
  border: 2px solid #3d3d3d;
  border-radius: 12px;
  background-color: var(--wotaku-c-bg-elv);
  box-shadow: var(--wotaku-shadow-3);
  color: var(--wotaku-c-text-1);
  font-size: 13px;
  outline: none;
}

.section-menu-group-label {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 2px;
  color: var(--wotaku-c-text-3);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.04em;
  user-select: none;
}

.section-menu-group-label:not(:first-child) {
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--wotaku-c-divider);
}

.section-menu-subcontent {
  min-width: 190px;
}

.section-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  padding: 6px 8px;
  border-radius: 8px;
  color: var(--wotaku-c-text-1);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  user-select: none;
  outline: none;
}

.section-menu-item[data-highlighted] {
  background-color: var(--wotaku-c-brand-soft);
  color: var(--wotaku-c-brand-1);
}

.section-menu-item[data-disabled] {
  opacity: 0.5;
  cursor: not-allowed;
}

.section-menu-item-icon,
.section-menu-chevron {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--wotaku-c-text-3);
  transition: color 0.15s;
}

.section-menu-item[data-highlighted] .section-menu-item-icon,
.section-menu-item[data-highlighted] .section-menu-chevron {
  color: currentColor;
}

.section-menu-chevron {
  margin-left: auto;
}

.section-menu-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.section-menu-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 16px;
  height: 16px;
  margin-left: auto;
  color: var(--wotaku-c-brand-1);
}

.section-menu-check[data-state='unchecked'] {
  visibility: hidden;
}

.section-menu-check span {
  width: 16px;
  height: 16px;
}

.section-menu-separator {
  height: 1px;
  margin: 4px 6px;
  background-color: var(--wotaku-c-divider);
}

.section-menu-sheet-body {
  padding-top: 2px;
}

.section-menu-sheet-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.section-menu-sheet-body .section-menu-item:hover,
.section-menu-sheet-body .section-menu-item:focus-visible {
  background-color: var(--wotaku-c-brand-soft);
  color: var(--wotaku-c-brand-1);
}

.section-menu-sheet-body .section-menu-item:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: -2px;
}

@media (pointer: coarse) {
  .section-menu-item {
    min-height: 40px;
    font-size: 14px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .section-menu-content[data-state='open'] {
    animation: section-menu-in 120ms ease-out;
  }

  .section-menu-content[data-state='closed'] {
    animation: section-menu-out 90ms ease-in;
  }
}

@keyframes section-menu-in {
  from {
    opacity: 0;
    transform: scale(0.97);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes section-menu-out {
  from {
    opacity: 1;
    transform: scale(1);
  }

  to {
    opacity: 0;
    transform: scale(0.97);
  }
}
</style>
