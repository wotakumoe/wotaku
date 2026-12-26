/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  getTabAnchor,
  getUniqueAnchor,
  parseTabLabel,
  stripHeadingMarkup
} from '../../shared/tab-anchors.ts'

export interface CollapsibleTarget {
  pageId: string
  anchor: string
  label: string
  tabs: string[]
  tabLabel: string
  path: string[]
}

const collectedByPage = new Map<string, CollapsibleTarget[]>()

function getPageId(page: string) {
  return '/' + page.replace(/\.md$/, '').replace(/\/index$/, '/')
}

function extractCollapsibleTargets(src: string, pageId: string): CollapsibleTarget[] {
  const targets: CollapsibleTarget[] = []
  const body = src.startsWith('---') ? src.replace(/^---[\s\S]*?---\n?/, '') : src
  const lines = body.split('\n')
  const containerStack: string[] = []
  const tabPath: string[] = []
  const tabLabels: string[] = []
  const collapsibleStack: string[] = []
  const tabAnchorCounts = new Map<string, number>()
  const collapsibleAnchorCounts = new Map<string, number>()

  const getTabsDepth = () => containerStack.filter((name) => name === 'tabs').length
  const getTabs = () => tabPath.filter(Boolean)

  for (const line of lines) {
    const containerOpenMatch = line.match(/^\s*:{3,}\s*([A-Za-z][\w-]*)\b/)

    if (containerOpenMatch) {
      containerStack.push(containerOpenMatch[1].toLowerCase())
    } else if (/^\s*:{3,}\s*$/.test(line)) {
      const closed = containerStack.pop()

      if (closed === 'tabs') {
        const depth = getTabsDepth()
        tabPath.length = depth
        tabLabels.length = depth
      }
    }

    const tabMatch = line.match(/^\s*==\s+(.+)$/)

    if (tabMatch && containerStack.includes('tabs')) {
      const rawTitle = tabMatch[1]
      const parsed = parseTabLabel(rawTitle)

      if (parsed.label) {
        const depth = getTabsDepth()
        tabPath[depth - 1] = getTabAnchor(rawTitle, tabAnchorCounts)
        tabPath.length = depth
        tabLabels[depth - 1] = stripHeadingMarkup(parsed.label)
        tabLabels.length = depth
      }

      continue
    }

    const collapsibleMatch = line.match(
      /^\s*<Collapsible\b(?=[^>]*\btitle=(['"])(.*?)\1)[^>]*>\s*$/i
    )

    if (collapsibleMatch) {
      const parsed = parseTabLabel(collapsibleMatch[2])
      const label = stripHeadingMarkup(parsed.label)

      if (!parsed.label) continue

      const anchor =
        parsed.anchor || getUniqueAnchor(parsed.label, collapsibleAnchorCounts)
      const tabs = getTabs()
      const path = [...collapsibleStack, anchor]

      if (tabs.length && containerStack.includes('tabs')) {
        targets.push({
          pageId,
          anchor,
          label: label || anchor,
          tabs,
          tabLabel: tabLabels.filter(Boolean).at(-1) || tabs.at(-1) || '',
          path
        })
      }

      collapsibleStack.push(anchor)
      continue
    }

    if (/^\s*<\/Collapsible>\s*$/i.test(line)) {
      collapsibleStack.pop()
    }
  }

  return targets
}

export function collectPageCollapsibles(src: string, page: string) {
  const pageId = getPageId(page)
  collectedByPage.set(pageId, extractCollapsibleTargets(src, pageId))
}

function getDedupedCollapsibleTargets() {
  const seen = new Set<string>()
  const deduped: CollapsibleTarget[] = []

  for (const targets of collectedByPage.values()) {
    for (const target of targets) {
      const key = [target.pageId, target.path.join('/'), target.tabs.join('/')].join(
        '\x00'
      )

      if (seen.has(key)) continue

      seen.add(key)
      deduped.push(target)
    }
  }

  return deduped
}

export function writeCollapsibleIndex(outDir: string) {
  const targets = getDedupedCollapsibleTargets()
  const targetsPath = join(outDir, 'collapsible-index.json')
  writeFileSync(targetsPath, JSON.stringify(targets), 'utf-8')
  console.log(
    `[collapsible-index] wrote ${targets.length} collapsible targets -> ${targetsPath}`
  )
}

export function collapsibleIndexDevPlugin() {
  return {
    name: 'collapsible-index-dev',
    configureServer(server: any) {
      server.middlewares.use('/collapsible-index.json', (_req: any, res: any) => {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(getDedupedCollapsibleTargets()))
      })
    }
  }
}
