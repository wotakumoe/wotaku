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
import {
  getCollapsibleHeadingAnchor,
  getTabAnchor,
  getTabHeadingAnchor,
  getUniqueAnchor,
  parseTabLabel,
  slugifyAnchor,
  stripHeadingMarkup
} from '../../shared/tab-anchors.ts'

export interface PageLink {
  href: string
  linkText: string
  pageId: string
  anchor: string
  titles: string[]
  tabs?: string[]
  tables?: string[]
  mirror?: string
  related?: string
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

interface TableMoreBlock {
  anchor: string
  startLine: number
  endLine: number
}

const isPipeLine = (line: string) => line.trim().startsWith('|')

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

// Find `data-table-more` anchors in document order (mirrors tableMorePlugin).
function findTableMoreBlocks(lines: string[]): TableMoreBlock[] {
  const blocks: TableMoreBlock[] = []
  const n = lines.length
  let count = 0
  let i = 0

  while (i < n) {
    if (!isMoreMarker(lines[i])) {
      i++
      continue
    }
    // Marker must directly follow a table run.
    let t = i - 1

    while (t >= 0 && lines[t].trim() === '') t--

    if (t < 0 || !isPipeLine(lines[t])) {
      i++
      continue
    }

    let runStart = t

    while (runStart - 1 >= 0 && isPipeLine(lines[runStart - 1])) runStart--

    let hasDelimiter = false

    for (let k = runStart; k <= t; k++) {
      if (isDelimiterRow(lines[k])) {
        hasDelimiter = true
        break
      }
    }

    if (!hasDelimiter) {
      i++
      continue
    }
    // Hidden rows: bare pipe lines or a full table.
    let h = i + 1

    while (h < n && lines[h].trim() === '') h++

    let hiddenEnd = -1
    let firstIsFullTable = false

    if (h < n && isPipeLine(lines[h])) {
      if (h + 1 < n && isPipeLine(lines[h + 1]) && isDelimiterRow(lines[h + 1])) {
        // Full second table needs a body row.
        if (h + 2 < n && isPipeLine(lines[h + 2])) {
          let e = h + 2

          while (e + 1 < n && isPipeLine(lines[e + 1])) e++

          hiddenEnd = e
          firstIsFullTable = true
        }
      } else {
        let e = h

        while (e + 1 < n && isPipeLine(lines[e + 1])) e++

        hiddenEnd = e
      }
    }

    if (hiddenEnd === -1) {
      i++
      continue
    }
    // One block per <more> section; anchors mirror the renderer counter.
    if (firstIsFullTable) {
      blocks.push({
        anchor: String(count++),
        startLine: runStart,
        endLine: hiddenEnd
      })
      i = hiddenEnd + 1
      continue
    }

    blocks.push({
      anchor: String(count++),
      startLine: runStart,
      endLine: hiddenEnd
    })
    let end = hiddenEnd

    while (true) {
      let m = end + 1

      while (m < n && lines[m].trim() === '') m++

      if (m >= n || !isMoreMarker(lines[m])) break

      let h2 = m + 1

      while (h2 < n && lines[h2].trim() === '') h2++

      if (h2 >= n || !isPipeLine(lines[h2])) break
      // Bare rows only; stop at repeated header.
      if (h2 + 1 < n && isPipeLine(lines[h2 + 1]) && isDelimiterRow(lines[h2 + 1])) break

      let e = h2

      while (e + 1 < n && isPipeLine(lines[e + 1])) e++

      blocks.push({ anchor: String(count++), startLine: h2, endLine: e })
      end = e
    }

    i = end + 1
  }

  return blocks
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

  const body = src.startsWith('---') ? src.replace(/^---[\s\S]*?---\n?/, '') : src
  const lines = body.split('\n')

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

  // Anchors must match the renderer `data-table-more` counter.
  const tableMoreBlocks = findTableMoreBlocks(lines)

  const tablesForLine = (idx: number): string[] => {
    const out: string[] = []

    for (const block of tableMoreBlocks) {
      if (idx >= block.startLine && idx <= block.endLine) out.push(block.anchor)
    }

    return out
  }

  const pushLink = (
    href: string,
    linkText: string,
    lineIdx: number,
    extra?: { mirror?: string; related?: string }
  ) => {
    const tabs = getCurrentTabPath()
    const tables = tablesForLine(lineIdx)
    const key = [href, currentAnchor, tabs.join('/')].join('\x00')
    const existing = seenLinks.get(key)

    if (existing) {
      if (tables.length) {
        const merged = [...(existing.tables ?? [])]

        for (const anchor of tables) {
          if (!merged.includes(anchor)) merged.push(anchor)
        }

        existing.tables = merged
      }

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
      ...(extra?.mirror ? { mirror: extra.mirror } : {}),
      ...(extra?.related ? { related: extra.related } : {})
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
        link.tables?.join('/') ?? ''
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
