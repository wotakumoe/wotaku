<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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

defineOptions({ name: 'DataTable' })

interface ResolvedCell extends DataTableCell {
  col: number
  row: number
}

interface ResolvedRow extends Omit<DataTableRow, 'cells'> {
  cells: ResolvedCell[]
}

const props = defineProps<{ model: DataTableModel }>()

const shell = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const tableEl = ref<HTMLTableElement>()

const hoveredRow = ref<{ sectionIndex: number; rowIndex: number } | null>(null)
const openAnchors = ref<string[]>([])
const activeRowKey = ref<string | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const scrollHintSeen = ref(false)
let resizeObserver: ResizeObserver | undefined
let scrollFrame = 0
let columnFrame = 0
let containerWidth = 0
let pendingScrollLeft: number | null = null
let scrollHintKey = ''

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
    applySelectedRow(key)
  },
  { immediate: true }
)

watch(
  requestedTableMoreAnchors,
  (anchors) => {
    applyRequestedAnchors(anchors)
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
  if (index === 0) return false

  for (let i = 1; i < index; i++) {
    if (!isSectionOpen(i)) return false
  }

  return true
}

function sectionRowHidden(index: number) {
  return !isSectionOpen(index)
}

function rememberScrollPosition() {
  pendingScrollLeft = scroller.value?.scrollLeft ?? null
}

function restoreScrollPosition(left: number) {
  const el = scroller.value

  if (!el || Math.abs(el.scrollLeft - left) <= 0.5) return

  el.scrollLeft = left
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

function measureScroll() {
  const el = scroller.value

  if (!el) return

  const max = Math.max(0, el.scrollWidth - el.clientWidth)

  if (el.scrollLeft < 0) {
    el.scrollLeft = 0
  } else if (el.scrollLeft > max) {
    el.scrollLeft = max
  }

  const left = el.scrollLeft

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
  })
}

function onResize() {
  updateOverflow()
  scheduleColumnWidthSync()
}

onMounted(() => {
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

  resizeObserver = new ResizeObserver(onResize)
  if (scroller.value) resizeObserver.observe(scroller.value)
  if (tableEl.value) resizeObserver.observe(tableEl.value)
  measureScroll()
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener(TABLE_EXPAND_EVENT, onExpandEvent)
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      syncColumnWidths()
      updateOverflow()
    })
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', onResize)
  window.removeEventListener(TABLE_EXPAND_EVENT, onExpandEvent)
  if (scrollFrame) cancelAnimationFrame(scrollFrame)
  if (columnFrame) cancelAnimationFrame(columnFrame)
})

const openAnchorAttr = computed(() => openAnchors.value.join(','))
</script>

<template>
  <div
    ref="shell"
    class="dt-shell"
    :class="{ 'dt-shell-compact': model.compact }"
    :data-open-more="openAnchorAttr"
    :data-active-row="activeRowKey ?? undefined"
  >
    <div class="dt-viewport">
      <div
        ref="scroller"
        class="dt-scroll"
        :tabindex="canScrollLeft || canScrollRight ? 0 : undefined"
        :role="canScrollLeft || canScrollRight ? 'region' : undefined"
        :aria-label="canScrollLeft || canScrollRight ? 'Scrollable table' : undefined"
        @scroll.passive="onScroll"
      >
        <table
          ref="tableEl"
          class="dt-table"
          :class="{
            'dt-table-rowspan': hasRowspans,
            'dt-table-compact': model.compact
          }"
          @pointermove="updateHoveredRow"
          @pointerleave="clearHoveredRow"
        >
          <colgroup v-if="moreAnchors.length">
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
          <tbody
            v-for="(section, sectionIndex) in resolvedSections"
            :key="section.anchor ?? 'base'"
            :id="sectionId(sectionIndex)"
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
              :id="rowId(row.key)"
              :key="row.key"
              :data-row-key="row.key"
              :data-row-index="rowIndex"
              class="dt-row"
              :class="{
                'dt-row-hover': isRowHovered(sectionIndex, rowIndex),
                'dt-row-linked': activeRowKey === row.key,
                'dt-row-hidden': sectionRowHidden(sectionIndex)
              }"
              :tabindex="activeRowKey === row.key ? -1 : undefined"
              :aria-selected="activeRowKey === row.key ? 'true' : undefined"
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
        class="dt-fade dt-fade-right"
        :class="{ 'is-visible': canScrollRight }"
        aria-hidden="true"
      >
        <span class="dt-fade-icon i-hugeicons:chevron-right" />
      </div>
    </div>
  </div>
</template>
