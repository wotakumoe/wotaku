/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import matter from 'gray-matter'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { contentRoot } from '../paths.ts'
import { renderEmojiShortcodes } from '../markdown/emoji.ts'
import { readRelated } from '../data/related.ts'
import { createTableRowKeyTracker } from '../markdown/table.ts'
import { scanListItems } from '../markdown/list.ts'
import {
  getCollapsibleHeadingAnchor,
  getTabAnchor,
  getTabHeadingAnchor,
  getUniqueAnchor,
  parseTabLabel,
  slugifyAnchor,
  stripHeadingMarkup
} from '../../shared/tab-anchors.ts'

export interface TooltipInfo {
  id: string
  title: string
  text: string
}

export interface PageLink {
  href: string
  linkText: string
  pageId: string
  anchor: string
  titles: string[]
  tabs?: string[]
  tables?: string[]
  row?: string
  list?: string
  mirror?: string
  related?: string
  tooltips?: TooltipInfo[]
}

export interface TabTarget {
  pageId: string
  anchor: string
  tabs: string[]
}

interface PageSearchMetadata {
  links: PageLink[]
  tabTargets: TabTarget[]
}

interface TableLineInfo {
  row: string
  tables?: string[]
}

const isPipeLine = (line: string) => line.trim().includes('|')

function splitTableCells(line: string): string[] {
  let s = line.trim()

  if (s.startsWith('|')) s = s.slice(1)

  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)

  return s.split(/(?<!\\)\|/)
}

function isDelimiterRow(line: string): boolean {
  const cells = splitTableCells(line)
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell.trim()))
}

const isMoreMarker = (line: string) => /^<more\s*\/?>$/i.test(line.trim())

function tooltipPlainText(content: string) {
  return content
    .replace(/^---[\s\S]*?---\n?/, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const fenceOpenRe = /^\s*(`{3,}|~{3,})/

// Map body rows to row keys and `<more>` anchors like the table parser.
function scanTableRows(lines: string[]): Map<number, TableLineInfo> {
  const info = new Map<number, TableLineInfo>()
  const rowKeys = createTableRowKeyTracker()
  const n = lines.length
  let moreCount = 0
  let i = 0

  while (i < n) {
    const fence = lines[i].match(fenceOpenRe)

    if (fence) {
      const marker = fence[1][0]
      const minLength = fence[1].length
      i++

      while (i < n) {
        const close = lines[i].match(/^\s*(`{3,}|~{3,})\s*$/)

        if (close && close[1][0] === marker && close[1].length >= minLength) {
          i++
          break
        }

        i++
      }

      continue
    }

    if (!isPipeLine(lines[i]) || i + 1 >= n || !isDelimiterRow(lines[i + 1])) {
      i++
      continue
    }

    rowKeys.resetTable(lines[i])
    const baseRows: { line: number; key: string }[] = []
    const sections: {
      anchor: string
      rows: { line: number; key: string }[]
    }[] = []
    let line = i + 2

    while (line < n) {
      const text = lines[line]

      if (isPipeLine(text)) {
        if (isDelimiterRow(text)) break
        baseRows.push({ line, key: rowKeys.key(text) })
        line++
        continue
      }

      if (text.trim() === '') {
        let next = line + 1

        while (next < n && lines[next].trim() === '') next++

        if (next >= n || !isMoreMarker(lines[next])) break
        line = next
        continue
      }

      if (isMoreMarker(text.trim())) {
        const anchor = String(moreCount)
        line++

        while (line < n && lines[line].trim() === '') line++

        if (line >= n || !isPipeLine(lines[line])) break

        if (line + 1 < n && isDelimiterRow(lines[line + 1])) line += 2

        const rows: { line: number; key: string }[] = []
        rowKeys.resetSection()

        while (line < n && isPipeLine(lines[line])) {
          const bodyLine = lines[line]

          if (isDelimiterRow(bodyLine)) {
            line++
            continue
          }

          rows.push({ line, key: rowKeys.key(bodyLine) })
          line++
        }

        if (rows.length) {
          sections.push({ anchor, rows })
          moreCount++
        }

        continue
      }

      break
    }

    for (const row of baseRows) {
      info.set(row.line, { row: row.key })
    }

    for (const section of sections) {
      for (const row of section.rows) {
        info.set(row.line, { row: row.key, tables: [section.anchor] })
      }
    }

    i = line > i ? line : i + 1
  }

  return info
}

function extractSearchMetadataFromMarkdown(
  src: string,
  pageId: string
): PageSearchMetadata {
  const links: PageLink[] = []
  const seenLinks = new Map<string, PageLink>()
  const tabTargets = new Map<string, TabTarget>()
  const headingStack: string[] = []
  const slugCounts = new Map<string, number>()
  const tabAnchorCounts = new Map<string, number>()
  const collapsibleAnchorCounts = new Map<string, number>()
  const containerStack: string[] = []
  const tabPath: string[] = []
  const tabResetStack: {
    anchor: string
    headings: string[]
  }[] = []
  const collapsibleStack: {
    anchor: string
    headings: string[]
  }[] = []
  let currentAnchor = ''
  let extrepoEntryName: string | null = null

  const mirrorCache = new Map<
    string,
    { src: string; mirrors: string[]; title: string } | null
  >()

  const getMirrorUrls = (id: string) => {
    if (mirrorCache.has(id)) return mirrorCache.get(id)
    // Direct URL form needs no mirror file.
    if (/^https?:\/\/\S+$/i.test(id)) {
      let title = id

      try {
        title = new URL(id).hostname.replace(/^www\./i, '')
      } catch {
        /* keep raw */
      }

      const entry = { src: id, mirrors: [] as string[], title }
      mirrorCache.set(id, entry)
      return entry
    }

    try {
      const filePath = join(contentRoot, 'mirrors', `${id}.md`)

      if (!existsSync(filePath)) {
        mirrorCache.set(id, null)
        return null
      }

      const fileContent = readFileSync(filePath, 'utf-8')
      const { data, content } = matter(fileContent)
      const src = typeof data.src === 'string' ? data.src.trim() : ''
      const title =
        typeof data.title === 'string' && data.title.trim() ? data.title.trim() : id
      const urls: string[] = []
      const seen = new Set<string>()

      for (const m of content.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
        const url = m[0].replace(/[.,;:!?]+$/, '')

        if (!seen.has(url) && url !== src) {
          seen.add(url)
          urls.push(url)
        }
      }

      const entry = { src, mirrors: urls, title }
      mirrorCache.set(id, entry)
      return entry
    } catch {
      mirrorCache.set(id, null)
      return null
    }
  }

  const relatedCache = new Map<
    string,
    { title: string; links: { href: string; label: string }[] } | null
  >()

  const getRelatedData = (id: string) => {
    if (relatedCache.has(id)) return relatedCache.get(id)

    const item = readRelated(id)
    const entry = item ? { title: item.title, links: item.links } : null
    relatedCache.set(id, entry)
    return entry
  }

  const getMirrorMainLabel = (line: string, fallback: string) => {
    const linkRE = /\[([^\]]*)\]\((https?:\/\/[^)]+)\)/g
    let m: RegExpExecArray | null

    while ((m = linkRE.exec(line)) !== null) {
      const label = m[1].trim()

      if (!label || /^:.*:$/.test(label)) continue

      return renderEmojiShortcodes(label)
    }

    return fallback
  }

  const tooltipCache = new Map<string, TooltipInfo | null>()

  const getTooltipInfo = (id: string): TooltipInfo | null => {
    if (tooltipCache.has(id)) return tooltipCache.get(id) ?? null

    if (!id || /[\\/]|\.\./.test(id)) {
      tooltipCache.set(id, null)
      return null
    }

    try {
      const filePath = join(contentRoot, 'tooltips', `${id}.md`)

      if (!existsSync(filePath)) {
        tooltipCache.set(id, null)
        return null
      }

      const { data, content } = matter(readFileSync(filePath, 'utf-8'))
      const title =
        typeof data.title === 'string' && data.title.trim() ? data.title.trim() : id
      const entry: TooltipInfo = {
        id,
        title,
        text: tooltipPlainText(content.trim())
      }
      tooltipCache.set(id, entry)
      return entry
    } catch {
      tooltipCache.set(id, null)
      return null
    }
  }

  const body = src.startsWith('---') ? src.replace(/^---[\s\S]*?---\n?/, '') : src
  const lines = body.split('\n')
  const lineTooltipCache = new Map<number, TooltipInfo[]>()

  const getLineTooltips = (lineIdx: number) => {
    const cached = lineTooltipCache.get(lineIdx)

    if (cached) return cached

    const tooltips: TooltipInfo[] = []
    const seen = new Set<string>()
    const line = lines[lineIdx] ?? ''
    const markerRE = /==(.+?)==/g
    let match: RegExpExecArray | null

    while ((match = markerRE.exec(line)) !== null) {
      const id = match[1].trim()

      if (!id || /^(?:m|r|l):/.test(id)) continue

      const info = getTooltipInfo(id)

      if (!info || seen.has(info.id)) continue

      seen.add(info.id)
      tooltips.push(info)
    }

    lineTooltipCache.set(lineIdx, tooltips)
    return tooltips
  }

  const getAnchor = (text: string) => {
    const slug = slugifyAnchor(text)
    const count = slugCounts.get(slug) ?? 0
    slugCounts.set(slug, count + 1)
    return count === 0 ? slug : `${slug}-${count}`
  }

  const getCurrentTabPath = () => tabPath.filter(Boolean)

  const recordTabTarget = (anchor: string) => {
    const tabs = getCurrentTabPath()

    if (!anchor || !tabs.length) return

    tabTargets.set(anchor, { pageId, anchor, tabs })
  }

  const setHeading = (level: number, text: string, anchor?: string) => {
    const title = stripHeadingMarkup(text)

    if (!title) return

    headingStack[level] = title
    headingStack.length = level + 1
    currentAnchor = anchor || getAnchor(title)
    recordTabTarget(currentAnchor)
  }

  const getTitles = () => headingStack.filter(Boolean)

  const restoreHeadingState = (state: { anchor: string; headings: string[] }) => {
    currentAnchor = state.anchor
    headingStack.length = 0
    headingStack.push(...state.headings)
  }

  const getTabsDepth = () => containerStack.filter((name) => name === 'tabs').length

  // Match the Markdown table/list parsers' keys and anchors.
  const tableRows = scanTableRows(lines)
  const listItems = scanListItems(lines)

  const pushLink = (
    href: string,
    linkText: string,
    lineIdx: number,
    extra?: { mirror?: string; related?: string }
  ) => {
    const tabs = getCurrentTabPath()
    const lineInfo = tableRows.get(lineIdx)
    const tables = lineInfo?.tables ?? []
    const row = lineInfo?.row
    const list = listItems.get(lineIdx)
    const tooltips = getLineTooltips(lineIdx)
    const key = [href, currentAnchor, tabs.join('/'), row ?? '', list ?? ''].join('\x00')
    const existing = seenLinks.get(key)

    if (existing) {
      if (tables.length) {
        const merged = [...(existing.tables ?? [])]

        for (const anchor of tables) {
          if (!merged.includes(anchor)) merged.push(anchor)
        }

        existing.tables = merged
      }

      if (tooltips.length) {
        const merged = [...(existing.tooltips ?? [])]

        for (const tooltip of tooltips) {
          if (!merged.some((entry) => entry.id === tooltip.id)) merged.push(tooltip)
        }

        existing.tooltips = merged
      }

      if (row && !existing.row) existing.row = row
      if (list && !existing.list) existing.list = list
      if (extra?.mirror && !existing.mirror) existing.mirror = extra.mirror
      if (extra?.related && !existing.related) existing.related = extra.related

      return
    }

    const link: PageLink = {
      href,
      linkText,
      pageId,
      anchor: currentAnchor,
      titles: getTitles(),
      ...(tabs.length ? { tabs } : {}),
      ...(tables.length ? { tables } : {}),
      ...(row ? { row } : {}),
      ...(list ? { list } : {}),
      ...(extra?.mirror ? { mirror: extra.mirror } : {}),
      ...(extra?.related ? { related: extra.related } : {}),
      ...(tooltips.length ? { tooltips } : {})
    }
    seenLinks.set(key, link)
    links.push(link)
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    const containerOpenMatch = line.match(/^\s*:{3,}\s*([A-Za-z][\w-]*)\b/)

    if (containerOpenMatch) {
      const containerName = containerOpenMatch[1].toLowerCase()
      containerStack.push(containerName)

      if (containerName === 'tabs') {
        tabResetStack.push({
          anchor: currentAnchor,
          headings: [...headingStack]
        })
      }
    } else if (/^\s*:{3,}\s*$/.test(line)) {
      const closed = containerStack.pop()

      if (closed === 'tabs') {
        tabPath.length = getTabsDepth()
        const resetState = tabResetStack.pop()

        if (resetState) restoreHeadingState(resetState)
      } else if (closed === 'extrepo') {
        extrepoEntryName = null
      }
    }

    if (containerStack.includes('extrepo') && !containerStack.includes('tabs')) {
      const extrepoHeadingMatch = line.match(/^\s*==\s+(.+)$/)

      if (extrepoHeadingMatch) {
        extrepoEntryName = extrepoHeadingMatch[1].trim()
        continue
      }

      if (extrepoEntryName) {
        const fieldMatch = line.match(
          /^\s*-\s*(?:url|raw|src|manga|anime|novel)\s*:\s*(\S+)/
        )

        if (fieldMatch) {
          pushLink(fieldMatch[1].trim(), extrepoEntryName, i)
          continue
        }
      }
    }

    const tabMatch = line.match(/^\s*==\s+(.+)$/)

    if (tabMatch && containerStack.includes('tabs')) {
      const rawTitle = tabMatch[1]
      const parsed = parseTabLabel(rawTitle)

      if (parsed.label) {
        const depth = getTabsDepth()
        const anchor = getTabAnchor(rawTitle, tabAnchorCounts)
        const headingAnchor = getTabHeadingAnchor(anchor)
        tabPath[depth - 1] = anchor
        tabPath.length = depth

        // Mirror injected tab headings for deep-linking.
        setHeading(2, parsed.label, headingAnchor)
      }

      continue
    }

    const collapsibleMatch = line.match(
      /^\s*<Collapsible\b(?=[^>]*\btitle=(['"])(.*?)\1)[^>]*>\s*$/i
    )

    if (collapsibleMatch) {
      collapsibleStack.push({
        anchor: currentAnchor,
        headings: [...headingStack]
      })

      const parsed = parseTabLabel(collapsibleMatch[2])
      const collapsibleAnchor =
        parsed.anchor || getUniqueAnchor(parsed.label, collapsibleAnchorCounts)

      let nextLine = i + 1

      while (nextLine < lines.length && lines[nextLine].trim() === '') {
        nextLine++
      }

      // Mirror injected collapsible headings for deep-linking.
      if (!/^#{1,6}\s+/.test(lines[nextLine]?.trim() ?? '')) {
        setHeading(
          containerStack.includes('tabs') ? 3 : 2,
          parsed.label,
          getCollapsibleHeadingAnchor(collapsibleAnchor)
        )
      }

      continue
    }

    if (/^\s*<\/Collapsible>\s*$/i.test(line)) {
      const previous = collapsibleStack.pop()

      if (previous) restoreHeadingState(previous)

      continue
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)/)

    if (headingMatch) {
      const level = headingMatch[1].length - 1
      setHeading(level, headingMatch[2].trim())
      continue
    }

    const linkRE = /\[([^\]]*)\]\((https?:\/\/[^)]+)\)/g
    let m: RegExpExecArray | null

    while ((m = linkRE.exec(line)) !== null) {
      pushLink(m[2].trim(), renderEmojiShortcodes(m[1].trim()), i)
    }

    const bareRE = /<(https?:\/\/[^>]+)>/g

    while ((m = bareRE.exec(line)) !== null) {
      const href = m[1].trim()
      pushLink(href, href, i)
    }

    const mirrorRE = /==m:(.+?)==/g
    let pm: RegExpExecArray | null

    while ((pm = mirrorRE.exec(line)) !== null) {
      const id = pm[1].trim()

      if (!id) continue

      const mirror = getMirrorUrls(id)

      if (!mirror) continue

      const label = getMirrorMainLabel(line, mirror.title)
      const srcNorm = mirror.src.trim()

      for (const href of [mirror.src, ...mirror.mirrors]) {
        if (!href) continue

        const h = href.trim()
        // File src is the normal link; only mirrors get flagged.
        const isMainSrc = mirror.mirrors.length > 0 && h === srcNorm
        pushLink(h, label, i, isMainSrc ? undefined : { mirror: id })
      }
    }

    const relatedRE = /==r:(.+?)==/g
    let rm: RegExpExecArray | null

    while ((rm = relatedRE.exec(line)) !== null) {
      const id = rm[1].trim()

      if (!id) continue

      if (/^https?:\/\/\S+$/i.test(id)) {
        let label = id

        try {
          label = new URL(id).hostname.replace(/^www\./i, '')
        } catch {
          /* keep raw */
        }

        pushLink(id, renderEmojiShortcodes(label), i, { related: id })
        continue
      }

      const related = getRelatedData(id)

      if (!related) continue

      for (const link of related.links) {
        pushLink(link.href, renderEmojiShortcodes(link.label), i, {
          related: id
        })
      }
    }
  }

  return { links, tabTargets: [...tabTargets.values()] }
}

const collectedByPage = new Map<string, PageSearchMetadata>()

function getPageId(page: string) {
  return '/' + page.replace(/\.md$/, '').replace(/\/index$/, '/')
}

function getDedupedLinks() {
  const seen = new Map<string, number>()
  const deduped: PageLink[] = []

  for (const metadata of collectedByPage.values()) {
    for (const link of metadata.links) {
      const key = [
        link.href,
        link.pageId,
        link.anchor,
        link.tabs?.join('/') ?? '',
        link.tables?.join('/') ?? '',
        link.row ?? '',
        link.list ?? ''
      ].join('\x00')
      const idx = seen.get(key)

      if (idx !== undefined) {
        // Keep mirror/related tags so their indicators survive deduplication.
        if (link.mirror && !deduped[idx].mirror) {
          deduped[idx] = { ...deduped[idx], mirror: link.mirror }
        }

        if (link.related && !deduped[idx].related) {
          deduped[idx] = { ...deduped[idx], related: link.related }
        }

        if (link.tooltips?.length) {
          const merged = [...(deduped[idx].tooltips ?? [])]

          for (const tooltip of link.tooltips) {
            if (!merged.some((entry) => entry.id === tooltip.id)) merged.push(tooltip)
          }

          deduped[idx] = { ...deduped[idx], tooltips: merged }
        }

        continue
      }

      seen.set(key, deduped.length)
      deduped.push(link)
    }
  }

  return deduped
}

function getDedupedTabTargets() {
  const seen = new Set<string>()
  const deduped: TabTarget[] = []

  for (const metadata of collectedByPage.values()) {
    for (const target of metadata.tabTargets) {
      const key = [target.pageId, target.anchor, target.tabs.join('/')].join('\x00')

      if (seen.has(key)) continue

      seen.add(key)
      deduped.push(target)
    }
  }

  return deduped
}

export function collectPageLinks(src: string, page: string) {
  const pageId = getPageId(page)
  collectedByPage.set(pageId, extractSearchMetadataFromMarkdown(src, pageId))
}

export function writeUrlSearchIndex(outDir: string) {
  const links = getDedupedLinks()
  const linksPath = join(outDir, 'url-search-index.json')
  writeFileSync(linksPath, JSON.stringify(links), 'utf-8')
  console.log(`[url-search] wrote ${links.length} links -> ${linksPath}`)

  const tabTargets = getDedupedTabTargets()
  const tabTargetsPath = join(outDir, 'tab-search-index.json')
  writeFileSync(tabTargetsPath, JSON.stringify(tabTargets), 'utf-8')
  console.log(`[url-search] wrote ${tabTargets.length} tab targets -> ${tabTargetsPath}`)
}

export function urlSearchDevPlugin() {
  return {
    name: 'url-search-dev',
    configureServer(server: any) {
      server.middlewares.use('/url-search-index.json', (_req: any, res: any) => {
        const deduped = getDedupedLinks()
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(deduped))
      })
      server.middlewares.use('/tab-search-index.json', (_req: any, res: any) => {
        const deduped = getDedupedTabTargets()
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(deduped))
      })
    }
  }
}
