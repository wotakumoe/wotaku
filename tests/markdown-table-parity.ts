import type { MarkdownCompileResult } from '../src/build/markdown/compiler'

type Align = 'left' | 'center' | 'right'

interface CanonicalCell {
  content: string
  colspan: number
  rowspan: number
  align?: Align
  attrs: Record<string, string>
}

interface CanonicalSection {
  anchor?: string
  rows: CanonicalCell[][]
}

interface CanonicalTable {
  head: CanonicalCell[][]
  sections: CanonicalSection[]
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {}

  for (const match of raw.matchAll(
    /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g
  )) {
    attrs[match[1]!] = match[2] ?? match[3] ?? match[4] ?? ''
  }

  return attrs
}

function sortedAttrs(attrs: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(attrs)
      .filter(([, value]) => value !== '')
      .sort(([a], [b]) => a.localeCompare(b))
  )
}

function normalizedAlign(value: string | undefined): Align | undefined {
  return value === 'left' || value === 'center' || value === 'right' ? value : undefined
}

function legacyCell(attrsRaw: string, content: string): CanonicalCell {
  const attrs = parseAttrs(attrsRaw)
  const style = attrs.style ?? ''
  const align = normalizedAlign(style.match(/text-align:\s*(left|center|right)/)?.[1])
  const colspan = Number(attrs.colspan ?? 1)
  const rowspan = Number(attrs.rowspan ?? 1)

  delete attrs.style
  delete attrs.colspan
  delete attrs.rowspan

  return {
    content: content.replace(/^\n/, '').replace(/\n$/, '').trim(),
    colspan: Number.isFinite(colspan) ? colspan : 1,
    rowspan: Number.isFinite(rowspan) ? rowspan : 1,
    ...(align && align !== 'left' ? { align } : {}),
    attrs: sortedAttrs(attrs)
  }
}

function parseLegacyRows(rowsHtml: string, fallbackAligns?: Align[]) {
  const rows: CanonicalCell[][] = []
  let column = 0

  for (const rowMatch of rowsHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells: CanonicalCell[] = []
    column = 0

    for (const cellMatch of rowMatch[1]!.matchAll(
      /<t([dh])(\s[^>]*)?>([\s\S]*?)<\/t\1>/g
    )) {
      const cell = legacyCell(cellMatch[2] ?? '', cellMatch[3]!)
      // Legacy renderer omitted alignment on hidden <more> rows.
      const fallback = fallbackAligns?.[column]
      cells.push(
        !cell.align && fallback && fallback !== 'left'
          ? {
              content: cell.content,
              colspan: cell.colspan,
              rowspan: cell.rowspan,
              align: fallback,
              attrs: cell.attrs
            }
          : cell
      )
      column += cell.colspan
    }

    rows.push(cells)
  }

  return rows
}

function parseLegacyTable(html: string): CanonicalTable {
  const head: CanonicalCell[][] = []
  let baseRows: CanonicalCell[][] | undefined
  let pendingAnchor: string | undefined
  let headerAligns: Align[] = []
  const sections: CanonicalSection[] = []

  for (const match of html.matchAll(/<(thead|tbody)(\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
    const tag = match[1]
    const attrs = parseAttrs(match[2] ?? '')
    const body = match[3]!

    if (tag === 'thead') {
      const rows = parseLegacyRows(body)
      head.push(...rows)
      headerAligns = []
      for (const row of rows) {
        for (const cell of row) {
          for (let i = 0; i < cell.colspan; i++) {
            headerAligns.push(cell.align ?? 'left')
          }
        }
      }
      continue
    }

    const classes = (attrs.class ?? '').split(/\s+/).filter(Boolean)

    if (classes.includes('table-more-toggle')) {
      pendingAnchor = attrs['data-table-more']
      continue
    }

    if (classes.includes('table-more-hidden')) {
      const anchor = pendingAnchor ?? attrs['data-table-more']
      pendingAnchor = undefined
      sections.push({
        ...(anchor ? { anchor } : {}),
        rows: parseLegacyRows(body, headerAligns)
      })
      continue
    }

    if (baseRows) baseRows.push(...parseLegacyRows(body))
    else {
      baseRows = parseLegacyRows(body)
      sections.unshift({ rows: baseRows })
    }
  }

  if (!baseRows) sections.unshift({ rows: [] })

  return { head, sections }
}

function parseDataTable(html: string): CanonicalTable {
  const modelMatch = html.match(/^<DataTable :model='([^']*)'>/)
  if (!modelMatch) throw new Error(`Unrecognized DataTable block: ${html.slice(0, 120)}`)

  const model = JSON.parse(modelMatch[1]!) as {
    head: { key?: string; cells: Record<string, unknown>[] }[]
    sections: {
      anchor?: string
      rows: { key?: string; cells: Record<string, unknown>[] }[]
    }[]
  }
  const slots = new Map<string, string>()

  for (const match of html.matchAll(
    /<template #(c\d+)>([\s\S]*?)<\/template>(?=\n(?:<template #c\d+>|<\/DataTable>))/g
  )) {
    slots.set(match[1]!, match[2]!)
  }

  const toCell = (raw: Record<string, unknown>): CanonicalCell => {
    const slot = String(raw.slot)
    const attrs = sortedAttrs((raw.attrs as Record<string, string> | undefined) ?? {})

    return {
      content: (slots.get(slot) ?? '').trim(),
      colspan: Number(raw.colspan ?? 1),
      rowspan: Number(raw.rowspan ?? 1),
      ...((normalizedAlign(raw.align as string | undefined) ?? 'left') !== 'left'
        ? { align: normalizedAlign(raw.align as string | undefined) }
        : {}),
      attrs
    }
  }

  return {
    head: model.head.map((row) => row.cells.map(toCell)),
    sections: model.sections.map((section) => ({
      ...(section.anchor ? { anchor: section.anchor } : {}),
      rows: section.rows.map((row) => row.cells.map(toCell))
    }))
  }
}

function canonicalTable(block: string) {
  const table = block.startsWith('<table')
    ? parseLegacyTable(block)
    : parseDataTable(block)

  return `<canonical-table>${JSON.stringify(table)}</canonical-table>`
}

export function canonicalizeTables(html: string) {
  return html.replace(
    /<table[^>]*>[\s\S]*?<\/table>\n?|<DataTable :model='[^']*'>[\s\S]*?<\/DataTable>\n?/g,
    (block) =>
      canonicalTable(block.replace(/\n$/, '')) + (block.endsWith('\n') ? '\n' : '')
  )
}

function stripListKeys(html: string) {
  return html.replace(/\sdata-list-(?:key|parent-key)="[^"]*"/g, '')
}

function normalizePageDataCode<const T extends Record<string, unknown>>(data: T) {
  const normalized = { ...data }
  delete normalized.lastUpdated
  delete normalized.tableTargets
  delete normalized.tableMoreTargets
  delete normalized.listTargets
  return normalized
}

export function normalizeCompiledResult(result: MarkdownCompileResult) {
  return {
    html: stripListKeys(canonicalizeTables(stripListKeys(result.html))),
    vueSrc: stripListKeys(canonicalizeTables(stripListKeys(result.vueSrc))).replace(
      /export const __pageData = JSON\.parse\(("(?:[^"\\]|\\.)*")\)/,
      (_match, encoded: string) => {
        const data = JSON.parse(JSON.parse(encoded)) as Record<string, unknown>
        return `export const __pageData = JSON.parse(${JSON.stringify(
          JSON.stringify(normalizePageDataCode(data))
        )})`
      }
    ),
    pageData: normalizePageDataCode(
      result.pageData as unknown as Record<string, unknown>
    ),
    includes: result.includes
  }
}
