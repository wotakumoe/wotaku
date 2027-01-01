/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { SearchResult } from 'minisearch'
import type { Result } from './types'

import { escapeRegExp } from '../../../shared/client'

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function highlightUrl(url: string, query: string) {
  const needle = query.trim()

  if (!needle) return escapeHtml(url)

  const lowerUrl = url.toLowerCase()
  const lowerNeedle = needle.toLowerCase()
  let out = ''
  let cursor = 0
  let index = lowerUrl.indexOf(lowerNeedle)

  while (index !== -1) {
    out += escapeHtml(url.slice(cursor, index))
    out += `<mark class="url-highlight">${escapeHtml(
      url.slice(index, index + needle.length)
    )}</mark>`
    cursor = index + needle.length
    index = lowerUrl.indexOf(lowerNeedle, cursor)
  }

  return out + escapeHtml(url.slice(cursor))
}

export function formMarkRegex(terms: Set<string>) {
  return new RegExp(
    [...terms]
      .sort((a, b) => b.length - a.length)
      .map((term) => `(${escapeRegExp(term)})`)
      .join('|'),
    'gi'
  )
}

export function decodeHtml(html: string): string {
  const txt = document.createElement('textarea')
  txt.innerHTML = html
  return txt.value
}

export function toHistoryPathHtml(html: string): string {
  const stripped = decodeHtml(
    html
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  )

  if (stripped) return escapeHtml(stripped)

  return html.trim()
}

export function hasExcerptPreview(html?: string) {
  if (!html) return false

  for (let i = 0; i < html.length; i++) {
    const ch = html[i]

    if (ch === '<') {
      const close = html.indexOf('>', i + 1)

      if (close === -1) return false

      i = close
      continue
    }

    if (ch === '&') {
      const entity = html.slice(i, i + 6).toLowerCase()

      if (entity === '&nbsp;' || entity === '&#160;') {
        i += 5
        continue
      }

      return true
    }

    if (!/\s/.test(ch)) return true
  }

  return false
}

export function getPageKey(id: string) {
  return getDocId(id).replace(/\/$/, '')
}

export function getDocId(id: string) {
  const hashIndex = id.indexOf('#')
  return hashIndex === -1 ? id : id.slice(0, hashIndex)
}

export function getDocAnchor(id: string) {
  const hashIndex = id.indexOf('#')
  return hashIndex === -1 ? '' : id.slice(hashIndex + 1)
}

export interface SearchPageMeta {
  label: string
  order: number
  crumbs?: string[]
}

export function getPageLabel(key: string, pageMeta: Map<string, SearchPageMeta>) {
  return pageMeta.get(key)?.label ?? key.replace(/^\//, '')
}

export function getPageOrder(key: string, pageMeta: Map<string, SearchPageMeta>) {
  return pageMeta.get(key)?.order ?? Number.MAX_SAFE_INTEGER
}

export function getPageCrumbs(key: string, pageMeta: Map<string, SearchPageMeta>) {
  const crumbs = pageMeta.get(key)?.crumbs

  if (crumbs?.length) return crumbs

  const fallback = key.replace(/^\/+|\/+$/g, '')
  return fallback ? [fallback] : []
}

export function buildResultHref(
  pageId: string,
  tabs?: string[],
  anchor = '',
  tables?: string[],
  row?: string,
  list?: string
) {
  const params: string[] = []

  if (tabs?.length) {
    params.push(`t=${tabs.map((tab) => encodeURIComponent(tab)).join(',')}`)
  }

  let hash = ''

  if (anchor.startsWith('collapsible-')) {
    const collapsible = anchor.slice('collapsible-'.length)

    if (collapsible) params.push(`c=${encodeURIComponent(collapsible)}`)
  } else {
    const lastTab = tabs?.length ? tabs[tabs.length - 1] : ''
    const isRedundantTabHeading = Boolean(anchor) && anchor === `tab-${lastTab}`

    if (anchor && !isRedundantTabHeading) {
      hash = `#${encodeURIComponent(anchor)}`
    }
  }

  if (tables?.length) {
    params.push(`m=${tables.map((table) => encodeURIComponent(table)).join(',')}`)
  }

  if (row?.trim()) {
    params.push(`tb=${encodeURIComponent(row.trim())}`)
  }

  if (list?.trim()) {
    params.push(`li=${encodeURIComponent(list.trim())}`)
  }

  const query = params.length ? `?${params.join('&')}` : ''
  return `${pageId}${query}${hash}`
}

export function getSearchResultHref(item: SearchResult & Result) {
  const id = String(item.id)
  const hashIndex = id.indexOf('#')

  if (hashIndex < 0) {
    return buildResultHref(id, item.tabs, '', item.tables, item.row, item.list)
  }

  return buildResultHref(
    id.slice(0, hashIndex),
    item.tabs,
    id.slice(hashIndex + 1),
    item.tables,
    item.row,
    item.list
  )
}

export function stripNonCloneable(value: unknown): unknown {
  if (typeof value === 'function' || typeof value === 'symbol') return undefined

  if (!value || typeof value !== 'object') return value

  if (Array.isArray(value)) {
    return value
      .map((item) => stripNonCloneable(item))
      .filter((item) => item !== undefined)
  }

  const out: Record<string, unknown> = {}

  for (const [key, nestedValue] of Object.entries(value)) {
    const cloneable = stripNonCloneable(nestedValue)

    if (cloneable !== undefined) out[key] = cloneable
  }

  return out
}

export function getPageOrderEntries(
  pageMeta: Map<string, SearchPageMeta>
): [string, number][] {
  return [...pageMeta.entries()].map(([key, meta]) => [key, meta.order])
}

export const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
