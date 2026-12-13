/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { MarkdownExit as MarkdownRenderer } from 'markdown-exit'

interface ParsedRepoVariant {
  label: string
  url?: string
  repoUrl?: string
}

interface ParsedRepoRow {
  name: string
  indexUrl: string
  note?: string
  repoUrl?: string
  variants?: ParsedRepoVariant[]
  data?: string
}

interface ParsedRepoBuild {
  label: string
  raw?: string
  url?: string
}

interface ParsedRepoEntry {
  name: string
  url?: string
  src?: string
  raw?: string
  note?: string
  data?: string
  // Arbitrary named sub-entries under a `-- Label` line (e.g. several unrelated forks
  // grouped under one row).
  builds?: ParsedRepoBuild[]
}

import { parseExtRepoAttrs } from '../../shared/extension-repos/attrs.ts'

function isManualOrder(attrs: Record<string, string>): boolean {
  if (attrs.order !== undefined) return attrs.order === 'manual'

  const manual = attrs.manual?.toLowerCase()
  return manual === 'true' || manual === '1'
}

const FIELD_KEYS = new Set(['url', 'src', 'raw', 'note', 'data'])

function parseEntries(bodyLines: string[]): ParsedRepoEntry[] {
  const entries: ParsedRepoEntry[] = []
  let current: ParsedRepoEntry | null = null
  let currentBuild: ParsedRepoBuild | null = null

  for (const rawLine of bodyLines) {
    const line = rawLine.trim()

    if (!line) continue

    const headingMatch = line.match(/^==\s+(.+)$/)

    if (headingMatch) {
      if (current) entries.push(current)

      current = { name: headingMatch[1].trim() }
      currentBuild = null
      continue
    }

    const buildMatch = line.match(/^--\s+(.+)$/)

    if (buildMatch && current) {
      currentBuild = { label: buildMatch[1].trim() }
      current.builds ??= []
      current.builds.push(currentBuild)
      continue
    }

    const fieldMatch = line.match(/^-\s*([a-zA-Z]+)\s*:\s*(.+)$/)

    if (fieldMatch && current) {
      const key = fieldMatch[1].toLowerCase()
      const value = fieldMatch[2].trim()

      if (currentBuild) {
        if (key === 'raw') currentBuild.raw = value
        else if (key === 'url' || key === 'src') currentBuild.url = value

        continue
      }

      if (FIELD_KEYS.has(key)) {
        current[key as 'url' | 'src' | 'raw' | 'note' | 'data'] = value
      }
    }
  }

  if (current) entries.push(current)

  return entries
}

function nameMarkdown(entry: ParsedRepoEntry): string {
  const label = entry.url ? `[${entry.name}](${entry.url})` : entry.name
  return entry.src ? `${label} [:src:](${entry.src})` : label
}

export function extRepoPlugin(md: MarkdownRenderer): void {
  const MARKER = ':'
  const MIN_MARKERS = 3
  const NAME = 'extrepo'

  md.block.ruler.before(
    'fence',
    'ext_repo',
    (state, startLine, endLine, silent) => {
      let pos = state.bMarks[startLine] + state.tShift[startLine]
      let max = state.eMarks[startLine]

      let markerCount = 0

      while (pos < max && state.src[pos] === MARKER) {
        pos++
        markerCount++
      }

      if (markerCount < MIN_MARKERS) return false

      const params = state.src.slice(pos, max).trim()

      if (!params.toLowerCase().startsWith(NAME)) return false

      if (silent) return true

      let nextLine = startLine + 1
      let found = false

      while (nextLine < endLine) {
        let p = state.bMarks[nextLine] + state.tShift[nextLine]
        const m = state.eMarks[nextLine]

        if (p < m && state.sCount[nextLine] < state.blkIndent) break

        let cnt = 0

        while (p < m && state.src[p] === MARKER) {
          p++
          cnt++
        }

        if (cnt >= markerCount && state.src.slice(p, m).trim() === '') {
          found = true
          break
        }

        nextLine++
      }

      const bodyLines: string[] = []

      for (let i = startLine + 1; i < nextLine; i++) {
        bodyLines.push(state.src.slice(state.bMarks[i], state.eMarks[i]))
      }

      const attrs = parseExtRepoAttrs(params)
      const scheme = attrs.scheme || 'mihon'
      const from = attrs.from
      const manualAttr = isManualOrder(attrs) ? ' manual' : ''

      const rows: ParsedRepoRow[] = []

      for (const entry of parseEntries(bodyLines)) {
        const name = md.renderInline(nameMarkdown(entry), state.env)
        const note = entry.note ? md.render(entry.note) : undefined

        // Grouped entries (e.g. several unrelated Kotatsu forks bundled under one row)
        // carry a list of arbitrary-labeled `-- Label` / `raw:` sub-entries. Each build
        // renders as a nested, independently collapsible row.
        if (entry.builds?.length) {
          const groupVariants: ParsedRepoVariant[] = entry.builds
            .filter((b): b is ParsedRepoBuild & { raw: string } => Boolean(b.raw))
            .map((b) => ({
              label: b.label,
              url: b.raw,
              repoUrl: b.url
            }))

          if (groupVariants.length) {
            rows.push({
              name,
              indexUrl: groupVariants[0].url!,
              note,
              repoUrl: entry.src ?? entry.url,
              data: entry.data,
              variants: groupVariants
            })
          }

          continue
        }

        if (!entry.raw) continue

        rows.push({ name, indexUrl: entry.raw, note, data: entry.data })
      }

      const reposJson = JSON.stringify(rows).replace(/'/g, '&#39;')
      const fromAttr = from ? ` from="${from.replace(/"/g, '&quot;')}"` : ''

      const token = state.push('html_block', '', 0)
      token.map = [startLine, nextLine]
      token.content = `<ExtensionRepos scheme="${scheme}"${fromAttr}${manualAttr} :repos='${reposJson}' />\n`

      state.line = found ? nextLine + 1 : nextLine
      return true
    },
    { alt: ['paragraph', 'reference', 'blockquote', 'list'] }
  )
}
