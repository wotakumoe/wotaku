/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { MarkdownRenderer } from '@/theme/shared/client'
import type {
  DataTableAlign,
  DataTableCell,
  DataTableModel,
  DataTableRow,
  DataTableSection,
  DataTableTarget,
  DataTableTargets
} from '../../shared/table-model.ts'
import {
  parseTabLabel,
  slugifyAnchor,
  stripHeadingMarkup
} from '../../shared/tab-anchors.ts'

const MORE_RE = /^<more\s*\/?>$/i
const ATTRS_RE = /\s*\{([^{}]*)\}\s*$/
const HEADER_TARGET_RE = /\s*\{h\}\s*/
const COMPACT_MARKER_RE = /\s*\{c\}\s*/
const COMPACT_MARKER_STRIP_RE = /\s*\{c\}\s*/g

interface CellSource {
  raw: string
  colspan?: number
  attrs?: Record<string, string>
  explicitId?: string
}

interface ParsedSourceRow {
  cells: CellSource[]
}

interface ActiveCell extends DataTableCell {
  startRow: number
}

interface ParsedTable {
  columns: number
  aligns: DataTableAlign[]
  head: CellSource[]
  targetColumn?: number
  compact?: boolean
  sections: { anchor?: string; rows: ParsedSourceRow[] }[]
  endLine: number
}

function lineText(state: any, line: number) {
  return state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line])
}

function isPipeLine(line: string) {
  return line.trim().includes('|') && line.trim().length > 0
}

function splitCells(line: string): string[] {
  let source = line.trim()

  if (source.startsWith('|')) source = source.slice(1)

  if (source.endsWith('|') && !source.endsWith('\\|')) source = source.slice(0, -1)

  return source
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, '|').replace(/\\\\/g, '\\'))
}

function delimiterAlign(cell: string): DataTableAlign | undefined {
  const value = cell.trim()
  const left = value.startsWith(':')
  const right = value.endsWith(':')

  if (left && right) return 'center'
  if (left) return 'left'
  if (right) return 'right'
  return undefined
}

function parseDelimiter(line: string): (DataTableAlign | undefined)[] | null {
  if (!line.trim()) return null

  const cells = splitCells(line)

  if (!cells.length || !cells.every((cell) => /^:?-+:?$/.test(cell.trim()))) {
    return null
  }

  return cells.map((cell) => delimiterAlign(cell))
}

function parseCellAttrs(value: string): CellSource {
  const match = value.match(ATTRS_RE)

  if (!match) return { raw: value }

  const body = match[1].trim()

  if (!body || !/(?:^|\s)(?:#|\.|[a-zA-Z_][\w:-]*\s*=)/.test(body)) {
    return { raw: value }
  }

  const attrs: Record<string, string> = {}
  let explicitId: string | undefined

  for (const token of body.matchAll(
    /#([^\s#.]+)|\.([^\s#.]+)|([a-zA-Z_][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g
  )) {
    if (token[1]) {
      explicitId = token[1]
    } else if (token[2]) {
      attrs.class = attrs.class ? `${attrs.class} ${token[2]}` : token[2]
    } else if (token[3]) {
      attrs[token[3]] = token[4] ?? token[5] ?? token[6] ?? ''
    }
  }

  // Verify the full attribute block parsed.
  const stripped = body
    .replace(/#[^\s#.]+/g, '')
    .replace(/\.[^\s#.]+/g, '')
    .replace(/([a-zA-Z_][\w:-]*)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s]+)/g, '')
    .trim()

  if (stripped) return { raw: value }

  return {
    raw: value.slice(0, match.index).trim(),
    ...(Object.keys(attrs).length ? { attrs } : {}),
    ...(explicitId ? { explicitId } : {})
  }
}

function parseSourceCells(line: string): CellSource[] {
  const expanded: CellSource[] = []

  for (const rawValue of splitCells(line)) {
    if (rawValue === '' && expanded.length) {
      // Empty following cells extend the previous cell.
      const previous = expanded[expanded.length - 1]
      previous.colspan = (previous.colspan ?? 1) + 1
      continue
    }

    expanded.push(parseCellAttrs(rawValue.trim()))
  }

  return expanded
}

function uniqueRowKey(base: string, env: any) {
  const counts = (env.__wtRowKeyCounts ??= new Map<string, number>())
  const slug = base || 'row'
  const current = counts.get(slug) ?? 0
  counts.set(slug, current + 1)

  return current === 0 ? slug : `${slug}-${current + 1}`
}

function cellDisplayText(raw: string) {
  return stripHeadingMarkup(
    raw
      // Strip annotations when deriving titles.
      .replace(/==(?:[mlr]:)?.+?==/g, ' ')
      .replace(/:[a-z0-9_+-]+:/gi, ' ')
  )
    .replace(/[{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Strip `{h}` / `{c}` markers from header cells. */
function extractHeaderMarkers(head: CellSource[]) {
  let targetColumn: number | undefined
  let compact = false
  let column = 0

  for (const cell of head) {
    if (HEADER_TARGET_RE.test(cell.raw)) {
      if (targetColumn === undefined) targetColumn = column
      cell.raw = cell.raw.replace(HEADER_TARGET_RE, ' ').trim()
    }

    if (COMPACT_MARKER_RE.test(cell.raw)) {
      compact = true
      cell.raw = cell.raw.replace(COMPACT_MARKER_STRIP_RE, ' ').trim()
    }

    column += cell.colspan ?? 1
  }

  return { targetColumn, compact }
}

function cellAtColumn(cells: CellSource[], targetColumn: number) {
  let column = 0

  for (const cell of cells) {
    const span = cell.colspan ?? 1

    if (targetColumn >= column && targetColumn < column + span) return cell

    column += span
  }

  return undefined
}

function targetColumnLabel(cells: CellSource[], targetColumn: number) {
  const target = cellAtColumn(cells, targetColumn)
  const raw = target?.raw.trim()

  if (!raw || raw === '^^') return undefined

  return cellDisplayText(raw) || undefined
}

function rowSourceLabel(
  cells: CellSource[],
  targetColumn?: number,
  previousTargetLabel?: string
) {
  if (targetColumn !== undefined) {
    const target = cellAtColumn(cells, targetColumn)
    const raw = target?.raw.trim()

    if (raw === '^^' && previousTargetLabel) {
      return previousTargetLabel
    }

    if (raw && raw !== '^^') {
      const label = cellDisplayText(raw)

      if (label) return label
    }
  }

  for (const cell of cells) {
    const raw = cell.raw.trim()

    if (!raw || raw === '^^') continue

    const label = cellDisplayText(raw)

    if (label) return label
  }

  return ''
}

/** Track page-local row keys during table parsing. */
export function createTableRowKeyTracker() {
  const env: any = {}
  let rowNumber = 0
  let targetColumn: number | undefined
  let previousTargetLabel: string | undefined

  return {
    resetTable(headerLine = '') {
      rowNumber = 0
      targetColumn = extractHeaderMarkers(parseSourceCells(headerLine)).targetColumn
      previousTargetLabel = undefined
    },
    resetSection() {
      previousTargetLabel = undefined
    },
    key(line: string) {
      const cells = parseSourceCells(line)
      const label =
        targetColumn !== undefined
          ? (targetColumnLabel(cells, targetColumn) ?? previousTargetLabel)
          : undefined

      if (label) previousTargetLabel = label

      const key = rowKeyInfoForRow(
        cells,
        rowNumber,
        env,
        targetColumn,
        previousTargetLabel
      ).key
      rowNumber += 1
      return key
    }
  }
}

function rowKeyInfoForRow(
  cells: CellSource[],
  rowIndex: number,
  env: any,
  targetColumn?: number,
  previousTargetLabel?: string
) {
  const label = rowSourceLabel(cells, targetColumn, previousTargetLabel)
  const explicit = cells.find((cell) => cell.explicitId)?.explicitId
  const base = explicit ? slugifyAnchor(explicit) : slugifyAnchor(label)

  return {
    key: uniqueRowKey(base || `row-${rowIndex + 1}`, env),
    title: label || explicit?.trim() || ''
  }
}

function cellsWidth(cells: CellSource[]) {
  return cells.reduce((total, cell) => total + (cell.colspan ?? 1), 0)
}

function parseTable(state: any, startLine: number, endLine: number): ParsedTable | null {
  if (startLine + 1 >= endLine) return null

  const headerLine = lineText(state, startLine)

  if (!isPipeLine(headerLine)) return null

  const delimiter = parseDelimiter(lineText(state, startLine + 1))

  if (!delimiter) return null

  const head = parseSourceCells(headerLine)

  if (!head.length) return null

  const { targetColumn, compact } = extractHeaderMarkers(head)
  let columns = Math.max(cellsWidth(head), delimiter.length)
  const aligns = Array.from({ length: columns }, (_, i) => delimiter[i] ?? 'left')
  const sections: ParsedTable['sections'] = [{ rows: [] }]
  let line = startLine + 2

  const pushBodyLine = (bodyLine: string) => {
    const cells = parseSourceCells(bodyLine)

    if (!cells.length) return

    sections[sections.length - 1].rows.push({ cells })
    columns = Math.max(columns, cellsWidth(cells))
  }

  while (line < endLine) {
    const text = lineText(state, line)

    if (isPipeLine(text)) {
      // A delimiter after a body line starts a new table.
      if (parseDelimiter(text)) break

      pushBodyLine(text)
      line++
      continue
    }

    if (text.trim() === '') {
      // Blank lines belong only before a <more> marker.
      let next = line + 1

      while (next < endLine && lineText(state, next).trim() === '') next++

      if (next >= endLine || !MORE_RE.test(lineText(state, next).trim())) break

      line = next
      continue
    }

    if (MORE_RE.test(text.trim())) {
      const moreCount = state.env.__tableMoreCount ?? 0
      state.env.__tableMoreCount = moreCount + 1
      const anchor = String(moreCount)
      const section: ParsedTable['sections'][number] = { anchor, rows: [] }

      line++
      while (line < endLine && lineText(state, line).trim() === '') line++

      if (line >= endLine || !isPipeLine(lineText(state, line))) {
        state.env.__tableMoreCount = moreCount
        break
      }

      // Repeated tables reuse the first table's head.
      const maybeDelimiter =
        line + 1 < endLine ? parseDelimiter(lineText(state, line + 1)) : null

      if (maybeDelimiter) line += 2

      const pushSectionRows = (bodyLine: string) => {
        const cells = parseSourceCells(bodyLine)

        if (!cells.length) return

        section.rows.push({ cells })
        columns = Math.max(columns, cellsWidth(cells))
      }

      while (line < endLine && isPipeLine(lineText(state, line))) {
        const bodyLine = lineText(state, line)

        if (parseDelimiter(bodyLine)) {
          line++
          continue
        }

        pushSectionRows(bodyLine)
        line++
      }

      if (section.rows.length) {
        sections.push(section)
      } else {
        state.env.__tableMoreCount = moreCount
      }

      continue
    }

    break
  }

  while (aligns.length < columns) aligns.push('left')

  return {
    columns,
    aligns,
    head,
    ...(targetColumn !== undefined ? { targetColumn } : {}),
    ...(compact ? { compact } : {}),
    sections,
    endLine: line
  }
}

function resolveSections(
  parsed: ParsedTable,
  state: any,
  makeCell: (source: CellSource, align: DataTableAlign) => DataTableCell,
  rowTitles: Record<string, string>
): DataTableSection[] {
  const result: DataTableSection[] = []
  let rowNumber = 0

  for (const parsedSection of parsed.sections) {
    const rows: DataTableRow[] = []
    let previousOwners: (ActiveCell | null)[] = []
    let previousTargetLabel: string | undefined
    const sectionRowOffset = rowNumber

    parsedSection.rows.forEach((sourceRow, localRowIndex) => {
      const rowIndex = sectionRowOffset + localRowIndex
      const targetLabel =
        parsed.targetColumn !== undefined
          ? targetColumnLabel(sourceRow.cells, parsed.targetColumn)
          : undefined
      const info = rowKeyInfoForRow(
        sourceRow.cells,
        rowNumber,
        state.env,
        parsed.targetColumn,
        targetLabel ?? previousTargetLabel
      )
      if (targetLabel) previousTargetLabel = targetLabel
      const row: DataTableRow = {
        key: info.key,
        cells: []
      }

      if (info.title) rowTitles[info.key] = info.title
      rowNumber += 1

      const currentOwners: (ActiveCell | null)[] = []
      let column = 0

      for (const source of sourceRow.cells) {
        const span = source.colspan ?? 1
        const align = parsed.aligns[column] ?? 'left'

        if (source.raw === '^^') {
          const owner = previousOwners[column]

          if (owner) {
            owner.rowspan = Math.max(owner.rowspan ?? 1, rowIndex - owner.startRow + 1)

            for (let k = 0; k < (owner.colspan ?? 1); k++) {
              currentOwners[column + k] = owner
            }

            column += owner.colspan ?? 1
            continue
          }
        }

        const cell: ActiveCell = {
          ...makeCell(source, align),
          startRow: rowIndex,
          rowspan: 1
        }

        row.cells.push(cell)

        for (let k = 0; k < span; k++) {
          currentOwners[column + k] = cell
        }

        column += span
      }

      previousOwners = currentOwners
      rows.push(row)
    })

    for (const row of rows) {
      for (const cell of row.cells) {
        delete cell.startRow
        if (cell.rowspan === 1) delete cell.rowspan
        if (cell.colspan === 1) delete cell.colspan
        if (!cell.align) delete cell.align
      }
    }

    result.push({
      ...(parsedSection.anchor ? { anchor: parsedSection.anchor } : {}),
      rows
    })
  }

  return result
}

function buildModel(
  parsed: ParsedTable,
  state: any
): {
  model: DataTableModel
  slotContents: string[]
  rowTitles: Record<string, string>
} {
  const slotContents: string[] = []
  const rowTitles: Record<string, string> = {}

  const makeCell = (source: CellSource, align: DataTableAlign): DataTableCell => {
    const slot = `c${slotContents.length}`
    slotContents.push(source.raw)
    const attrs = { ...source.attrs }

    // Row ids belong on the row, not the cell.
    delete attrs.id

    return {
      slot,
      ...(source.colspan && source.colspan > 1 ? { colspan: source.colspan } : {}),
      align,
      ...(Object.keys(attrs).length ? { attrs } : {})
    }
  }

  const head: DataTableRow[] = [
    {
      cells: parsed.head.map((source, i) => makeCell(source, parsed.aligns[i] ?? 'left'))
    }
  ]

  const sections = resolveSections(parsed, state, makeCell, rowTitles)

  return {
    model: {
      columns: parsed.aligns,
      ...(parsed.compact ? { compact: true } : {}),
      head,
      sections
    },
    slotContents,
    rowTitles
  }
}

function serializeModel(model: DataTableModel) {
  return JSON.stringify(model).replace(
    /[<>&']/g,
    (char) =>
      ({
        '<': '\\u003c',
        '>': '\\u003e',
        '&': '\\u0026',
        "'": '\\u0027'
      })[char] ?? char
  )
}

export function dataTablePlugin(md: MarkdownRenderer): void {
  md.block.ruler.before(
    'table',
    'data_table',
    (state: any, startLine: number, endLine: number, silent: boolean) => {
      const parsed = parseTable(state, startLine, endLine)

      if (!parsed) return false

      if (silent) return true

      const { model, slotContents, rowTitles } = buildModel(parsed, state)
      const open = state.push('dt_table_open', '', 0)
      open.block = true
      open.map = [startLine, parsed.endLine]
      open.meta = { model, rowTitles }

      for (let i = 0; i < slotContents.length; i++) {
        const slotOpen = state.push('dt_slot_open', '', 0)
        slotOpen.meta = { slot: `c${i}` }

        const inline = state.push('inline', '', 0)
        inline.content = slotContents[i]
        inline.map = [startLine, parsed.endLine]
        inline.children = []

        state.push('dt_slot_close', '', 0)
      }

      state.push('dt_table_close', '', 0)
      state.line = parsed.endLine
      return true
    },
    { alt: ['paragraph', 'reference', 'blockquote', 'list'] }
  )

  // Replace the built-in table rule.
  md.block.ruler.disable('table')

  md.renderer.rules.dt_table_open = (tokens: any[], idx: number) => {
    const model = (tokens[idx].meta as { model: DataTableModel }).model
    return `<DataTable :model='${serializeModel(model)}'>\n`
  }
  md.renderer.rules.dt_slot_open = (tokens: any[], idx: number) => {
    const slot = (tokens[idx].meta as { slot: string }).slot
    return `<template #${slot}>`
  }
  md.renderer.rules.dt_slot_close = () => `</template>\n`
  md.renderer.rules.dt_table_close = () => `</DataTable>\n`

  md.core.ruler.after('tab_anchors', 'data_table_targets', (state: any) => {
    const tabStack: { anchor: string; label: string }[] = []
    const collapsibleStack: { anchor: string | null; label: string }[] = []
    const targets: DataTableTargets = {}
    const moreTargets: DataTableTargets = {}
    const readAttr = (source: string, name: string) => {
      const match = source.match(
        new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
      )

      return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim()
    }

    const currentTarget = (): DataTableTarget => {
      const target: DataTableTarget = {}
      const collapsibles = collapsibleStack.filter(
        (entry): entry is { anchor: string; label: string } => Boolean(entry.anchor)
      )

      if (tabStack.length) {
        target.tabPath = tabStack.map((entry) => entry.anchor)
        target.tabLabels = tabStack.map((entry) => entry.label)
      }
      if (collapsibles.length) {
        target.collapsiblePath = collapsibles.map((entry) => entry.anchor)
        target.collapsibleLabels = collapsibles.map((entry) => entry.label)
      }

      return target
    }

    const updateCollapsibles = (content: string) => {
      for (const match of content.matchAll(/<(\/?)collapsible\b([^>]*)>/gi)) {
        if (match[1]) {
          collapsibleStack.pop()
          continue
        }

        if (/\/\s*$/.test(match[2])) continue

        const anchor = readAttr(match[2], 'anchor') || null
        const rawTitle = readAttr(match[2], 'title')
        const label = stripHeadingMarkup(parseTabLabel(rawTitle).label).trim()

        collapsibleStack.push({ anchor, label: label || anchor || '' })
      }
    }

    for (const token of state.tokens) {
      if (token.type === 'tab_open') {
        const anchor = (token.meta as { anchor?: string } | undefined)?.anchor

        if (anchor) {
          const parsed = parseTabLabel(token.info ?? '')
          const label = stripHeadingMarkup(parsed.label).trim() || anchor
          tabStack.push({ anchor, label })
        }
      } else if (token.type === 'tab_close') {
        tabStack.pop()
      } else if (token.type === 'html_block') {
        updateCollapsibles(token.content)
      } else if (token.type === 'dt_table_open') {
        const meta = token.meta as {
          model: DataTableModel
          rowTitles?: Record<string, string>
        }
        const model = meta.model
        const rowTitles = meta.rowTitles ?? {}
        const baseTarget = currentTarget()

        for (const section of model.sections) {
          const target: DataTableTarget = {
            ...baseTarget,
            ...(section.anchor ? { moreAnchor: section.anchor } : {})
          }

          for (const row of section.rows) {
            if (!row.key) continue
            const rowTitle = rowTitles[row.key]
            targets[row.key] = {
              ...target,
              ...(rowTitle ? { rowTitle } : {})
            }
          }

          if (section.anchor) {
            moreTargets[section.anchor] = {
              ...(baseTarget.tabPath ? { tabPath: [...baseTarget.tabPath] } : {}),
              ...(baseTarget.collapsiblePath
                ? { collapsiblePath: [...baseTarget.collapsiblePath] }
                : {})
            }
          }
        }
      }
    }

    if (Object.keys(targets).length) state.env.tableTargets = targets
    if (Object.keys(moreTargets).length) state.env.tableMoreTargets = moreTargets
  })
}
