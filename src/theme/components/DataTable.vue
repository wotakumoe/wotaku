<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  DataTableAlign,
  DataTableCell,
  DataTableModel,
  DataTableRow
} from '../../shared/table-model'
import {
  TABLE_EXPAND_EVENT,
  requestTableUrlUpdate,
  requestedTableMoreAnchors,
  selectedTableRowKey,
  setSelectedTableRowKey
} from '../shared/table-nav'
import { tablePreviewSymbol } from '../shared/table-preview'
import { useCompactTable } from '../composables/use-compact-table'

defineOptions({ name: 'DataTable' })

interface ResolvedCell extends DataTableCell {
  col: number
  row: number
}

interface ResolvedRow extends Omit<DataTableRow, 'cells'> {
  cells: ResolvedCell[]
}

const props = defineProps<{ model: DataTableModel }>()
const isTablePreview = inject(tablePreviewSymbol, false)
const { compactTableEnabled } = useCompactTable()
const isCompact = computed(
  () => !isTablePreview && (Boolean(props.model.compact) || compactTableEnabled.value)
)

const shell = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const tableEl = ref<HTMLTableElement>()
const stickyTable = ref<HTMLTableElement>()

const hoveredRow = ref<{ sectionIndex: number; rowIndex: number } | null>(null)
const openAnchors = ref<string[]>([])
const activeRowKey = ref<string | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const scrollHintSeen = ref(false)
const isHeaderStuck = ref(false)
let resizeObserver: ResizeObserver | undefined
let scrollFrame = 0
let columnFrame = 0
let stickyFrame = 0
let pageScrollFrame = 0
let containerWidth = 0
let pendingScrollLeft: number | null = null
let scrollHintKey = ''
let stickyTopPx = 0
let stickyGeometryReady = false
let stickyScrollLeft = Number.NaN
let stickyScrollRange = -1
let cssStickyScrollSupported: boolean | undefined
let moreBarWidth = -1

const hasRowspans = computed(
  () =>
    props.model.head.some((row) => row.cells.some((cell) => (cell.rowspan ?? 1) > 1)) ||
    props.model.sections.some((section) =>
      section.rows.some((row) => row.cells.some((cell) => (cell.rowspan ?? 1) > 1))
    )
)

function resolveRows(rows: DataTableRow[]): ResolvedRow[] {
  let occupied: number[] = []

  return rows.map((row, rowIndex) => {
    const nextOccupied = occupied.map((remaining) => Math.max(0, remaining - 1))
    let col = 0
    const cells: ResolvedCell[] = []

    for (const cell of row.cells) {
      while ((occupied[col] ?? 0) > 0) col++

      const colspan = cell.colspan ?? 1
      const rowspan = cell.rowspan ?? 1

      cells.push({ ...cell, col, row: rowIndex })

      if (rowspan > 1) {
        for (let k = 0; k < colspan; k++) {
          nextOccupied[col + k] = Math.max(nextOccupied[col + k] ?? 0, rowspan - 1)
        }
      }

      col += colspan
    }

    occupied = nextOccupied
    return { ...row, cells }
  })
}

const resolvedSections = computed(() =>
  props.model.sections.map((section) => ({
    ...section,
    rows: resolveRows(section.rows)
  }))
)

const headRows = computed(() => resolveRows(props.model.head))

const activeRowPosition = computed(() => {
  const key = activeRowKey.value

  if (!key) return null

  for (
    let sectionIndex = 0;
    sectionIndex < resolvedSections.value.length;
    sectionIndex++
  ) {
    const rowIndex = resolvedSections.value[sectionIndex]!.rows.findIndex(
      (row) => row.key === key
    )

    if (rowIndex >= 0) return { sectionIndex, rowIndex }
  }

  return null
})

const rowspanColumns = computed(() => {
  const columns = new Set<number>()
  const rows = [
    ...headRows.value,
    ...resolvedSections.value.flatMap((section) => section.rows)
  ]

  for (const row of rows) {
    for (const cell of row.cells) {
      if ((cell.rowspan ?? 1) <= 1) continue

      const span = cell.colspan ?? 1

      for (let i = 0; i < span; i++) columns.add(cell.col + i)
    }
  }

  return columns
})

const moreAnchors = computed(() =>
  props.model.sections
    .map((section) => section.anchor)
    .filter((anchor): anchor is string => Boolean(anchor))
)

function applyRequestedAnchors(anchors: string[]) {
  let deepest = -1

  for (const anchor of anchors) {
    const index = moreAnchors.value.indexOf(anchor)
    if (index > deepest) deepest = index
  }

  openAnchors.value = deepest >= 0 ? moreAnchors.value.slice(0, deepest + 1) : []
}

function closestRowIndex(key: string) {
  return props.model.sections.findIndex((section) =>
    section.rows.some((row) => row.key === key)
  )
}

function openSectionIndex(index: number) {
  const anchors = moreAnchors.value.slice(0, Math.max(0, index))

  if (!anchors.every((anchor) => openAnchors.value.includes(anchor))) {
    openAnchors.value = anchors
  }
}

function applySelectedRow(key: string | null) {
  if (!key) {
    activeRowKey.value = null
    return
  }

  const sectionIndex = closestRowIndex(key)

  if (sectionIndex === -1) {
    activeRowKey.value = null
    return
  }

  activeRowKey.value = key

  if (sectionIndex > 0 && !isSectionOpen(sectionIndex)) {
    openSectionIndex(sectionIndex)
  }
}

watch(
  selectedTableRowKey,
  (key) => {
    if (!isTablePreview) applySelectedRow(key)
  },
  { immediate: true }
)

watch(
  requestedTableMoreAnchors,
  (anchors) => {
    if (!isTablePreview) applyRequestedAnchors(anchors)
  },
  { immediate: true }
)

function onExpandEvent(event: Event) {
  const detail = (event as CustomEvent<{ table?: HTMLElement }>).detail
  const target = detail?.table

  if (!target || !shell.value) return
  if (
    target !== shell.value &&
    !shell.value.contains(target) &&
    !target.contains(shell.value)
  ) {
    return
  }
  if (!moreAnchors.value.length) return

  const next = [...moreAnchors.value]

  if (next.join(',') === openAnchors.value.join(',')) return

  openAnchors.value = next
  void nextTick(() => {
    updateOverflow()
    scheduleStickyHeaderSync()
    requestTableUrlUpdate({
      table: shell.value!,
      row: activeRowKey.value ?? selectedTableRowKey.value,
      replace: true
    })
  })
}

function isSectionOpen(index: number) {
  if (index === 0) return true

  const anchor = props.model.sections[index]?.anchor

  return Boolean(anchor && openAnchors.value.includes(anchor))
}

function isControlVisible(index: number) {
  if (isTablePreview) return false
  if (index === 0) return false

  for (let i = 1; i < index; i++) {
    if (!isSectionOpen(i)) return false
  }

  return true
}

function sectionRowHidden(index: number) {
  if (isTablePreview) return false
  return !isSectionOpen(index)
}

function rememberScrollPosition() {
  pendingScrollLeft = scroller.value?.scrollLeft ?? null
}

function restoreScrollPosition(left: number) {
  const el = scroller.value

  if (!el || Math.abs(el.scrollLeft - left) <= 0.5) return

  el.scrollLeft = left
  applyStickyScroll(el.scrollLeft)
}

function toggleSection(index: number) {
  const anchor = props.model.sections[index]?.anchor

  if (!anchor) return

  const scrollLeft = pendingScrollLeft ?? scroller.value?.scrollLeft ?? 0
  pendingScrollLeft = null

  if (isSectionOpen(index)) {
    openAnchors.value = openAnchors.value.slice(0, Math.max(0, index - 1))
  } else {
    openAnchors.value = moreAnchors.value.slice(0, index)
  }

  if (activeRowKey.value) {
    const rowSection = closestRowIndex(activeRowKey.value)

    if (rowSection > 0 && !isSectionOpen(rowSection)) {
      activeRowKey.value = null
      setSelectedTableRowKey(null)
    }
  }

  void nextTick(() => {
    restoreScrollPosition(scrollLeft)
    updateOverflow()
    scheduleStickyHeaderSync()
    requestTableUrlUpdate({
      table: shell.value!,
      row: activeRowKey.value ?? selectedTableRowKey.value
    })
    requestAnimationFrame(() => {
      restoreScrollPosition(scrollLeft)
      measureScroll()
    })
  })
}

function sectionId(index: number) {
  const anchor = props.model.sections[index]?.anchor
  return anchor ? `dt-more-section-${anchor}` : undefined
}

function cellAttrs(cell: DataTableCell) {
  if (!cell.attrs) return undefined

  const { class: _class, ...rest } = cell.attrs
  return rest
}

function cellStyle(cell: DataTableCell) {
  if (!cell.align || cell.align === 'left') return undefined
  return { textAlign: cell.align satisfies DataTableAlign }
}

function cellClasses(cell: ResolvedCell, sectionIndex?: number) {
  const span = cell.colspan ?? 1
  const rowspan = cell.rowspan ?? 1
  const hovered = hoveredRow.value
  const active = activeRowPosition.value
  const rowActive =
    sectionIndex !== undefined &&
    hovered !== null &&
    hovered.sectionIndex === sectionIndex &&
    hovered.rowIndex >= cell.row &&
    hovered.rowIndex < cell.row + rowspan
  const linkedRow =
    sectionIndex !== undefined &&
    active !== null &&
    active.sectionIndex === sectionIndex &&
    active.rowIndex === cell.row
  const linked = linkedRow && rowspan === 1
  const linkedStart =
    linked &&
    sectionIndex !== undefined &&
    resolvedSections.value[sectionIndex]?.rows[cell.row]?.cells.find(
      (rowCell) => (rowCell.rowspan ?? 1) === 1
    )?.col === cell.col

  return {
    'dt-row-active': rowActive,
    'dt-cell-linked': linked,
    'dt-cell-linked-start': linkedStart,
    'dt-cell-merged': span > 1 || rowspan > 1,
    'dt-col-rowspan': rowspanColumns.value.has(cell.col),
    [cell.attrs?.class ?? '']: Boolean(cell.attrs?.class)
  }
}

function isRowHovered(sectionIndex: number, rowIndex: number) {
  const hovered = hoveredRow.value
  return hovered?.sectionIndex === sectionIndex && hovered.rowIndex === rowIndex
}

function rowId(key: string | undefined) {
  return key ? `dt-row-${key}` : undefined
}

function updateHoveredRow(event: PointerEvent) {
  if (event.pointerType === 'touch') return

  const target = event.target

  if (!(target instanceof Element)) {
    hoveredRow.value = null
    return
  }

  const tbody = target.closest<HTMLElement>('tbody[data-section-index]')
  const cell = target.closest<HTMLElement>('td[data-row-index]')

  if (!tbody || !cell) {
    hoveredRow.value = null
    return
  }

  const sectionIndex = Number(tbody.dataset.sectionIndex)
  let rowIndex = Number(cell.dataset.rowIndex)

  if (!Number.isFinite(sectionIndex) || !Number.isFinite(rowIndex)) {
    hoveredRow.value = null
    return
  }

  if (Number(cell.getAttribute('rowspan') ?? 1) > 1) {
    const rows = tbody.querySelectorAll<HTMLElement>('tr.dt-row[data-row-index]')

    for (const row of rows) {
      const rect = row.getBoundingClientRect()

      if (event.clientY >= rect.top && event.clientY < rect.bottom) {
        rowIndex = Number(row.dataset.rowIndex)
        break
      }
    }
  }

  if (isRowHovered(sectionIndex, rowIndex)) return

  hoveredRow.value = { sectionIndex, rowIndex }
}

function clearHoveredRow() {
  hoveredRow.value = null
}

function supportsCssStickyScroll() {
  if (cssStickyScrollSupported !== undefined) return cssStickyScrollSupported

  cssStickyScrollSupported =
    typeof CSS !== 'undefined' &&
    CSS.supports('animation-timeline: scroll()') &&
    CSS.supports('scroll-timeline: --dt-sticky-scroll inline') &&
    CSS.supports('timeline-scope: --dt-sticky-scroll')

  return cssStickyScrollSupported
}

function applyStickyScroll(left: number) {
  const sticky = stickyTable.value

  if (!sticky) return

  if (supportsCssStickyScroll()) {
    if (sticky.style.transform) sticky.style.removeProperty('transform')
    return
  }

  if (Math.abs(left - stickyScrollLeft) < 0.01) return

  stickyScrollLeft = left
  sticky.style.transform = `translate3d(${-left}px, 0, 0)`
}

function syncStickyScrollRange(range: number) {
  const root = shell.value

  if (!root || Math.abs(range - stickyScrollRange) < 0.01) return

  stickyScrollRange = range
  root.style.setProperty('--dt-sticky-scroll-range', `${range}px`)
}

function computeStickyTop() {
  return 0
}

function measureStickyColumns(count: number) {
  const table = tableEl.value

  if (!table || count <= 0) return null

  const tableRect = table.getBoundingClientRect()

  if (!(tableRect.width > 0)) return null

  const widths = Array.from({ length: count }, () => 0)
  const spans: { col: number; span: number; width: number }[] = []

  function visit(root: ParentNode) {
    for (const cell of root.querySelectorAll<HTMLTableCellElement>(
      'th[data-col], td[data-col]'
    )) {
      const col = Number(cell.dataset.col)
      const span = Number(cell.dataset.colspan ?? 1)

      if (!Number.isInteger(col) || col < 0 || col >= count) continue
      if (!Number.isInteger(span) || span <= 0) continue

      const rect = cell.getBoundingClientRect()

      if (!(rect.width > 0)) continue

      const clampedSpan = Math.min(span, count - col)

      if (clampedSpan === 1) {
        widths[col] = Math.max(widths[col] ?? 0, rect.width)
      } else {
        spans.push({ col, span: clampedSpan, width: rect.width })
      }
    }
  }

  const thead = table.querySelector<HTMLTableSectionElement>(':scope > thead')

  if (thead) visit(thead)

  if (widths.some((width) => !width)) {
    for (const tbody of table.querySelectorAll<HTMLTableSectionElement>(
      ':scope > tbody'
    )) {
      visit(tbody)
      if (!widths.some((width) => !width)) break
    }
  }

  let progress = true

  while (progress) {
    progress = false

    for (const span of spans) {
      const cols: number[] = []

      for (let i = span.col; i < span.col + span.span; i++) cols.push(i)

      const missing = cols.filter((col) => !widths[col])

      if (missing.length !== 1) continue

      const known = cols.reduce((sum, col) => sum + (widths[col] ?? 0), 0)

      widths[missing[0]!] = Math.max(0, span.width - known)
      progress = true
    }
  }

  const missingCols = widths
    .map((width, index) => (width > 0 ? -1 : index))
    .filter((index) => index >= 0)

  if (missingCols.length) {
    const known = widths.reduce((sum, width) => sum + width, 0)
    const remaining = Math.max(0, tableRect.width - known)
    const fallback = remaining / missingCols.length

    for (const index of missingCols) widths[index] = fallback > 0 ? fallback : 80
  }

  const total = widths.reduce((sum, width) => sum + width, 0)

  if (!(total > 0)) return null

  if (Math.abs(total - tableRect.width) > 0.5) {
    const scale = tableRect.width / total

    for (let i = 0; i < widths.length; i++) widths[i] = (widths[i] ?? 0) * scale
  }

  return { width: tableRect.width, widths }
}

function updateHeaderStuck() {
  const el = shell.value

  if (!el || !stickyGeometryReady) {
    isHeaderStuck.value = false
    return
  }

  const rect = el.getBoundingClientRect()
  const stuck = rect.top < stickyTopPx && rect.bottom > stickyTopPx

  if (stuck !== isHeaderStuck.value) isHeaderStuck.value = stuck
}

function syncStickyHeader() {
  const shellEl = shell.value
  const table = tableEl.value
  const sticky = stickyTable.value

  if (!shellEl || !table || !sticky) return

  const thead = table.querySelector<HTMLTableSectionElement>(':scope > thead')
  const cols = [
    ...sticky.querySelectorAll<HTMLTableColElement>(':scope > colgroup > col')
  ]
  const measured = measureStickyColumns(cols.length || props.model.columns.length)

  if (!measured || !thead) {
    stickyGeometryReady = false
    isHeaderStuck.value = false
    return
  }

  sticky.style.width = `${measured.width}px`
  measured.widths.forEach((width, index) => {
    const col = cols[index]

    if (col) col.style.width = `${width}px`
  })

  const headHeight = thead.getBoundingClientRect().height

  shellEl.style.setProperty('--dt-sticky-head-height', `${headHeight}px`)

  stickyTopPx = computeStickyTop()
  shellEl.style.setProperty('--dt-sticky-top', `${stickyTopPx}px`)
  const scrollEl = scroller.value

  if (scrollEl) {
    syncStickyScrollRange(Math.max(0, scrollEl.scrollWidth - scrollEl.clientWidth))
  }

  stickyGeometryReady = true
  applyStickyScroll(scrollEl?.scrollLeft ?? 0)
  updateHeaderStuck()
}

function scheduleStickyHeaderSync() {
  if (stickyFrame) return

  stickyFrame = requestAnimationFrame(() => {
    stickyFrame = 0
    syncStickyHeader()
  })
}

function onPageScroll() {
  if (pageScrollFrame) return

  pageScrollFrame = requestAnimationFrame(() => {
    pageScrollFrame = 0
    updateHeaderStuck()
  })
}

function onStickyWheel(event: WheelEvent) {
  const el = scroller.value

  if (!el) return

  if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return

  const previous = el.scrollLeft

  el.scrollLeft += event.deltaX

  if (el.scrollLeft !== previous) {
    event.preventDefault()
    applyStickyScroll(el.scrollLeft)
  }
}

function syncMoreBarWidth() {
  const el = scroller.value
  const root = shell.value

  if (!el || !root) return

  const width = el.getBoundingClientRect().width

  if (Math.abs(width - moreBarWidth) < 0.01) return

  moreBarWidth = width
  root.style.setProperty('--dt-more-width', `${width}px`)
}

function measureScroll() {
  const el = scroller.value

  if (!el) return

  applyStickyScroll(el.scrollLeft)
  syncMoreBarWidth()

  const max = Math.max(0, el.scrollWidth - el.clientWidth)

  if (el.scrollLeft < 0) {
    el.scrollLeft = 0
  } else if (el.scrollLeft > max) {
    el.scrollLeft = max
  }

  const left = el.scrollLeft

  syncStickyScrollRange(max)
  applyStickyScroll(left)

  if (!scrollHintSeen.value && max > 0 && left > max * 0.1) {
    scrollHintSeen.value = true
    if (scrollHintKey) {
      try {
        sessionStorage.setItem(scrollHintKey, '1')
      } catch {
        // Ignore storage failures.
      }
    }
  }

  canScrollLeft.value = left > 1.5
  canScrollRight.value = max > 0 && !scrollHintSeen.value
}

function updateOverflow() {
  if (scrollFrame) return

  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    measureScroll()
  })
}

function onScroll() {
  measureScroll()
}

function syncColumnWidths() {
  const table = tableEl.value

  if (!table || !moreAnchors.value.length) return

  const cols = [...table.querySelectorAll<HTMLTableColElement>(':scope > colgroup > col')]

  if (!cols.length) return

  table.classList.remove('dt-width-locked')
  table.style.removeProperty('width')
  for (const col of cols) col.style.removeProperty('width')

  // Reveal hidden rows to measure widths, then lock columns.
  table.classList.add('dt-measuring')
  const tableWidth = table.getBoundingClientRect().width
  const widths = cols.map(() => 0)

  for (const cell of table.querySelectorAll<HTMLTableCellElement>('th, td')) {
    if (Number(cell.dataset.colspan ?? 1) !== 1) continue

    const col = Number(cell.dataset.col)

    if (!Number.isInteger(col) || col < 0 || col >= widths.length) continue

    const width = cell.getBoundingClientRect().width

    if (width > widths[col]) widths[col] = width
  }

  table.classList.remove('dt-measuring')
  cols.forEach((col, index) => {
    if (widths[index]) col.style.width = `${widths[index]}px`
  })
  table.style.width = `${tableWidth}px`
  table.classList.add('dt-width-locked')
  containerWidth = scroller.value?.clientWidth ?? 0
}

function scheduleColumnWidthSync() {
  if (!moreAnchors.value.length) return

  const width = scroller.value?.clientWidth ?? 0

  if (width === containerWidth || columnFrame) return

  columnFrame = requestAnimationFrame(() => {
    columnFrame = 0
    syncColumnWidths()
    syncStickyHeader()
  })
}

function onResize() {
  updateOverflow()
  scheduleColumnWidthSync()
  scheduleStickyHeaderSync()
}

watch(isCompact, () => {
  if (import.meta.env.SSR) return

  nextTick(() => {
    syncColumnWidths()
    syncStickyHeader()
    updateOverflow()
  })
})

onMounted(() => {
  if (isTablePreview) return

  applyRequestedAnchors(requestedTableMoreAnchors.value)
  applySelectedRow(selectedTableRowKey.value)

  const shells = [...document.querySelectorAll('.dt-shell')]
  const index = shell.value ? shells.indexOf(shell.value) : -1
  scrollHintKey = `wotaku:table-scroll-hint:${window.location.pathname}:${index}`
  try {
    scrollHintSeen.value = sessionStorage.getItem(scrollHintKey) === '1'
  } catch {
    // Ignore storage failures.
  }

  syncColumnWidths()
  syncStickyHeader()

  resizeObserver = new ResizeObserver(onResize)
  if (scroller.value) resizeObserver.observe(scroller.value)
  if (tableEl.value) resizeObserver.observe(tableEl.value)
  measureScroll()
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('scroll', onPageScroll, { passive: true })
  window.addEventListener(TABLE_EXPAND_EVENT, onExpandEvent)
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      syncColumnWidths()
      syncStickyHeader()
      updateOverflow()
    })
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', onPageScroll)
  window.removeEventListener(TABLE_EXPAND_EVENT, onExpandEvent)
  if (scrollFrame) cancelAnimationFrame(scrollFrame)
  if (columnFrame) cancelAnimationFrame(columnFrame)
  if (stickyFrame) cancelAnimationFrame(stickyFrame)
  if (pageScrollFrame) cancelAnimationFrame(pageScrollFrame)
})

const openAnchorAttr = computed(() => openAnchors.value.join(','))
</script>

<template>
  <div
    ref="shell"
    class="dt-shell"
    :class="{
      'dt-shell-compact': isCompact,
      'dt-sticky-active': isHeaderStuck
    }"
    :data-open-more="isTablePreview ? undefined : openAnchorAttr"
    :data-active-row="isTablePreview ? undefined : (activeRowKey ?? undefined)"
  >
    <div class="dt-viewport">
      <div
        v-if="!isTablePreview"
        class="dt-sticky-head"
        :inert="!isHeaderStuck"
        :aria-hidden="isHeaderStuck ? undefined : 'true'"
        @wheel="onStickyWheel"
      >
        <div class="dt-sticky-head-clip">
          <table ref="stickyTable" class="dt-sticky-table">
            <colgroup>
              <col v-for="column in model.columns.length" :key="column" />
            </colgroup>
            <thead>
              <tr v-for="(row, rowIndex) in headRows" :key="rowIndex">
                <th
                  v-for="cell in row.cells"
                  :key="cell.slot"
                  scope="col"
                  :colspan="cell.colspan && cell.colspan > 1 ? cell.colspan : undefined"
                  :rowspan="cell.rowspan && cell.rowspan > 1 ? cell.rowspan : undefined"
                  :style="cellStyle(cell)"
                  :data-col="cell.col"
                  :data-colspan="cell.colspan ?? 1"
                  class="dt-cell dt-head-cell"
                  :class="cellClasses(cell)"
                  v-bind="cellAttrs(cell)"
                >
                  <slot :name="cell.slot" />
                </th>
              </tr>
            </thead>
          </table>
        </div>
      </div>
      <div
        ref="scroller"
        class="dt-scroll"
        :tabindex="!isTablePreview && (canScrollLeft || canScrollRight) ? 0 : undefined"
        :role="
          !isTablePreview && (canScrollLeft || canScrollRight) ? 'region' : undefined
        "
        :aria-label="
          !isTablePreview && (canScrollLeft || canScrollRight)
            ? 'Scrollable table'
            : undefined
        "
        @scroll.passive="onScroll"
      >
        <table
          ref="tableEl"
          class="dt-table"
          :class="{
            'dt-table-rowspan': hasRowspans,
            'dt-table-compact': isCompact
          }"
          @pointermove="updateHoveredRow"
          @pointerleave="clearHoveredRow"
        >
          <colgroup v-if="moreAnchors.length">
            <col v-for="column in model.columns.length" :key="column" />
          </colgroup>
          <thead :inert="isHeaderStuck" :aria-hidden="isHeaderStuck ? 'true' : undefined">
            <tr v-for="(row, rowIndex) in headRows" :key="rowIndex">
              <th
                v-for="cell in row.cells"
                :key="cell.slot"
                scope="col"
                :colspan="cell.colspan && cell.colspan > 1 ? cell.colspan : undefined"
                :rowspan="cell.rowspan && cell.rowspan > 1 ? cell.rowspan : undefined"
                :style="cellStyle(cell)"
                :data-col="cell.col"
                :data-colspan="cell.colspan ?? 1"
                class="dt-cell dt-head-cell"
                :class="cellClasses(cell)"
                v-bind="cellAttrs(cell)"
              >
                <slot :name="cell.slot" />
              </th>
            </tr>
          </thead>
          <tbody
            v-for="(section, sectionIndex) in resolvedSections"
            :key="section.anchor ?? 'base'"
            :id="isTablePreview ? undefined : sectionId(sectionIndex)"
            :data-section-index="sectionIndex"
          >
            <tr
              v-if="section.anchor && isControlVisible(sectionIndex)"
              class="dt-more-row"
            >
              <td :colspan="model.columns.length" class="dt-more-cell">
                <div class="dt-more-bar">
                  <button
                    type="button"
                    class="dt-more-toggle"
                    :data-more-anchor="section.anchor"
                    :aria-expanded="isSectionOpen(sectionIndex)"
                    :aria-controls="sectionId(sectionIndex)"
                    @pointerdown="rememberScrollPosition"
                    @click="toggleSection(sectionIndex)"
                  >
                    <span class="dt-more-label">
                      {{ isSectionOpen(sectionIndex) ? 'Show less' : 'Show more' }}
                    </span>
                    <span
                      class="dt-more-icon i-hugeicons:chevron-down"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </td>
            </tr>
            <tr
              v-for="(row, rowIndex) in section.rows"
              :id="isTablePreview ? undefined : rowId(row.key)"
              :key="row.key"
              :data-row-key="isTablePreview ? undefined : row.key"
              :data-preview-row-key="isTablePreview ? row.key : undefined"
              :data-row-index="rowIndex"
              class="dt-row"
              :class="{
                'dt-row-hover': isRowHovered(sectionIndex, rowIndex),
                'dt-row-linked': activeRowKey === row.key,
                'dt-row-hidden': sectionRowHidden(sectionIndex),
                'dt-row-striped': rowIndex % 2 === 1
              }"
              :tabindex="!isTablePreview && activeRowKey === row.key ? -1 : undefined"
              :aria-selected="
                !isTablePreview && activeRowKey === row.key ? 'true' : undefined
              "
            >
              <td
                v-for="cell in row.cells"
                :key="cell.slot"
                class="dt-cell"
                :class="cellClasses(cell, sectionIndex)"
                :colspan="cell.colspan && cell.colspan > 1 ? cell.colspan : undefined"
                :rowspan="cell.rowspan && cell.rowspan > 1 ? cell.rowspan : undefined"
                :style="cellStyle(cell)"
                :data-col="cell.col"
                :data-row-index="rowIndex"
                :data-colspan="cell.colspan ?? 1"
                v-bind="cellAttrs(cell)"
              >
                <slot :name="cell.slot" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div
        v-if="!isTablePreview"
        class="dt-fade dt-fade-right"
        :class="{ 'is-visible': canScrollRight }"
        aria-hidden="true"
      >
        <span class="dt-fade-icon i-hugeicons:chevron-right" />
      </div>
    </div>
  </div>
</template>
