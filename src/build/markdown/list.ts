/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { MarkdownRenderer } from '@/theme/shared/client'
import type { ListItemTarget, ListItemTargets } from '../../shared/list-model.ts'
import {
  parseTabLabel,
  slugifyAnchor,
  stripHeadingMarkup
} from '../../shared/tab-anchors.ts'

const ATTRS_RE = /\s*\{([^{}]*)\}\s*$/
const ATTR_TOKEN_RE =
  /#([^\s#.]+)|\.([^\s#.]+)|([a-zA-Z_][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g

interface ParsedListContent {
  content: string
  explicitId?: string
}

/** Parse trailing `{#id .class}` attributes the same way `@mdit/plugin-attrs` does. */
export function splitListTrailingAttrs(raw: string): ParsedListContent {
  const match = raw.match(ATTRS_RE)

  if (!match) return { content: raw }

  const body = match[1].trim()

  if (!body || !/(?:^|\s)(?:#|\.|[a-zA-Z_][\w:-]*\s*=)/.test(body)) {
    return { content: raw }
  }

  let explicitId: string | undefined

  for (const token of body.matchAll(ATTR_TOKEN_RE)) {
    if (token[1]) explicitId = token[1]
  }

  const stripped = body
    .replace(/#[^\s#.]+/g, '')
    .replace(/\.[^\s#.]+/g, '')
    .replace(/([a-zA-Z_][\w:-]*)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s]+)/g, '')
    .trim()

  if (stripped) return { content: raw }

  return {
    content: raw.slice(0, match.index).trim(),
    ...(explicitId ? { explicitId } : {})
  }
}

/** Strip Markdown, tooltip, mirror, related, emoji and HTML markup from a list label. */
export function stripListItemMarkup(raw: string) {
  const { content } = splitListTrailingAttrs(raw)

  return content
    .replace(/\[([!x]?)\|\|(.+?)\|\|\]\([^)]*\)/g, '$2')
    .replace(/([!x]?)\|\|(.+?)\|\|/g, '$2')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<(?:https?:\/\/)?[^>]*>/gi, ' ')
    .replace(/==(?:[mlr]:)?.+?==/g, ' ')
    .replace(/:[a-z0-9_+-]+:/gi, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/\{[^{}]*\}/g, ' ')
    .replace(/^\s*\[[ xX]\]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function uniqueListItemKey(base: string, env: any) {
  const counts = (env.__wtListKeyCounts ??= new Map<string, number>())
  const slug = base || 'item'
  const current = counts.get(slug) ?? 0
  counts.set(slug, current + 1)

  return current === 0 ? slug : `${slug}-${current + 1}`
}

/**
 * Track page-local list item keys during parsing. The search scanner uses the same
 * tracker so links can be mapped to the exact list item rendered in the page.
 */
export function createListItemKeyTracker() {
  const env: any = {}
  let itemNumber = 0

  return {
    next(raw: string, explicitId?: string) {
      const parsed = splitListTrailingAttrs(raw)
      const label = stripListItemMarkup(parsed.content)
      const id = explicitId ?? parsed.explicitId
      const base = slugifyAnchor(id || label)
      const key = uniqueListItemKey(base || `item-${itemNumber + 1}`, env)
      itemNumber += 1

      return {
        key,
        title: label || id?.trim() || ''
      }
    }
  }
}

function getDirectListItemInline(tokens: any[], openIndex: number) {
  const open = tokens[openIndex]

  for (let i = openIndex + 1; i < tokens.length; i++) {
    const token = tokens[i]

    if (
      token.type === 'list_item_close' ||
      token.type === 'bullet_list_open' ||
      token.type === 'ordered_list_open'
    ) {
      return null
    }

    if (token.type === 'inline') {
      if (token.level > open.level) return token
      return null
    }

    if (token.type === 'list_item_open') return null
  }

  return null
}

function getDirectListItemContent(tokens: any[], openIndex: number) {
  const inline = getDirectListItemInline(tokens, openIndex)
  if (!inline) return { raw: '', inline: null as any }

  return {
    raw: String(inline.content ?? '').split(/\r?\n/, 1)[0] ?? '',
    inline
  }
}

function stripInlineTrailingAttrs(inline: any, raw: string, content: string) {
  if (content === raw || !inline) return

  const suffix = raw.slice(content.length)
  if (!suffix) return

  inline.content = content + String(inline.content ?? '').slice(raw.length)

  const children = inline.children as any[] | undefined
  if (!children) return

  for (const child of children) {
    if (child?.type !== 'text' || typeof child.content !== 'string') continue
    if (!child.content.endsWith(suffix)) continue
    child.content = child.content.slice(0, -suffix.length)
    break
  }
}

export function listItemPlugin(md: MarkdownRenderer): void {
  md.core.ruler.after('tab_anchors', 'list_items', (state: any) => {
    const tracker = createListItemKeyTracker()
    const tabStack: { anchor: string; label: string }[] = []
    const collapsibleStack: { anchor: string | null; label: string }[] = []
    const itemStack: { key: string }[] = []
    const targets: ListItemTargets = {}

    const readAttr = (source: string, name: string) => {
      const match = source.match(
        new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
      )

      return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim()
    }

    const currentTarget = (): ListItemTarget => {
      const target: ListItemTarget = {}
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

    const tokens = state.tokens
    let stepsDepth = 0

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]

      if (token.type === 'steps_open') {
        stepsDepth++
        continue
      } else if (token.type === 'steps_close') {
        stepsDepth = Math.max(0, stepsDepth - 1)
        continue
      } else if (stepsDepth > 0) {
        continue
      }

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
      } else if (token.type === 'list_item_open') {
        const explicitId =
          typeof token.attrGet === 'function'
            ? (token.attrGet('id') ?? undefined)
            : undefined
        const { raw, inline } = getDirectListItemContent(tokens, i)
        const parsedRaw = splitListTrailingAttrs(raw)
        const info = tracker.next(raw, explicitId)
        stripInlineTrailingAttrs(inline, raw, parsedRaw.content)
        const parentKey = itemStack[itemStack.length - 1]?.key
        const target: ListItemTarget = {
          ...currentTarget(),
          ...(info.title ? { listItemTitle: info.title } : {}),
          ...(parentKey ? { parentKey } : {})
        }

        targets[info.key] = target
        token.attrSet('data-list-key', info.key)

        if (parentKey) token.attrSet('data-list-parent-key', parentKey)

        itemStack.push({ key: info.key })
      } else if (token.type === 'list_item_close') {
        itemStack.pop()
      }
    }

    if (Object.keys(targets).length) state.env.listTargets = targets
  })
}

interface ListStackEntry {
  indent: number
  key: string
}

const listMarkerRE = /^([ \t]*)([-+*]|\d{1,9}[.)])(?:[ \t]+(.*))?$/
const thematicBreakRE = /^([ \t]*)([-*_])(?:[ \t]*\2){2,}[ \t]*$/

/**
 * Scan Markdown source lines for list items using the same key sequence as the
 * parser so URL search links can point at rendered `data-list-key` values.
 * Links on item lines map to that item; links on continuation lines map to
 * their enclosing item.
 */
export function scanListItems(lines: string[]): Map<number, string> {
  const result = new Map<number, string>()
  const tracker = createListItemKeyTracker()
  const stack: ListStackEntry[] = []
  const fenceOpenRe = /^\s*(`{3,}|~{3,})/
  const n = lines.length
  let i = 0
  let stepsDepth = 0

  const indentWidth = (value: string) => {
    let width = 0
    for (const ch of value) width += ch === '\t' ? 4 - (width % 4) : 1
    return width
  }

  const popTo = (indent: number) => {
    while (stack.length && stack[stack.length - 1]!.indent >= indent) stack.pop()
  }

  while (i < n) {
    const line = lines[i] ?? ''
    const fence = line.match(fenceOpenRe)

    if (fence) {
      const marker = fence[1]![0]!
      const minLength = fence[1]!.length
      i++

      while (i < n) {
        const close = (lines[i] ?? '').match(/^\s*(`{3,}|~{3,})\s*$/)

        if (close && close[1]![0] === marker && close[1]!.length >= minLength) {
          i++
          break
        }

        i++
      }

      continue
    }

    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }

    if (stepsDepth > 0) {
      if (/^:{3,}\s+\S/.test(trimmed)) stepsDepth++
      else if (/^:{3,}\s*$/.test(trimmed)) stepsDepth--

      i++
      continue
    }

    if (/^:{3,}\s*steps\b/.test(trimmed)) {
      stepsDepth = 1
      i++
      continue
    }

    const indentRaw = line.match(/^[ \t]*/)?.[0] ?? ''
    const indent = indentWidth(indentRaw)

    if (thematicBreakRE.test(line)) {
      popTo(indent)
      i++
      continue
    }

    const marker = line.match(listMarkerRE)

    if (marker) {
      popTo(indent)
      const info = tracker.next(marker[3] ?? '')
      const entry = { indent, key: info.key }
      stack.push(entry)
      result.set(i, info.key)
      i++
      continue
    }

    // Non-list content. Indented lines that remain inside the current item
    // (continuations, nested paragraphs, block quotes) keep the item context.
    popTo(indent)

    if (stack.length) {
      result.set(i, stack[stack.length - 1]!.key)
    }

    i++
  }

  return result
}
