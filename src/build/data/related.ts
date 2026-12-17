/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import matter from 'gray-matter'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'pathe'
import { contentRoot } from '../paths.ts'

export interface RelatedLink {
  href: string
  label: string
}

export interface RelatedData {
  id: string
  title: string
  content: string
  links: RelatedLink[]
  frontmatter: Record<string, string>
}

const MARKDOWN_LINK_RE = /\[([^\]]*)\]\(([^)\s]+)\)/g
const BARE_URL_RE = /https?:\/\/[^\s<>"')\]]+/g
const SEARCHABLE_URL_RE = /^(?:https?:\/\/|\/)/i

function isIconOnlyLabel(label: string) {
  return !label.trim() || label.replace(/:([A-Za-z0-9_+-]+):/g, '').trim() === ''
}

function labelFromHref(href: string) {
  if (href.startsWith('/')) return href

  try {
    return new URL(href).hostname.replace(/^www\./i, '')
  } catch {
    return href
  }
}

export function extractRelatedLinks(content: string): RelatedLink[] {
  const links: RelatedLink[] = []
  const byHref = new Map<string, RelatedLink>()

  const push = (rawHref: string, rawLabel: string) => {
    const href = rawHref.trim().replace(/[.,;:!?]+$/, '')

    if (!SEARCHABLE_URL_RE.test(href)) return

    const label = isIconOnlyLabel(rawLabel) ? labelFromHref(href) : rawLabel.trim()
    const existing = byHref.get(href)

    if (existing) {
      if (isIconOnlyLabel(existing.label) && !isIconOnlyLabel(label))
        existing.label = label
      return
    }

    const link = { href, label }
    byHref.set(href, link)
    links.push(link)
  }

  for (const match of content.matchAll(MARKDOWN_LINK_RE)) {
    push(match[2], match[1])
  }

  for (const match of content.matchAll(BARE_URL_RE)) {
    push(match[0], '')
  }

  return links
}

export function parseRelated(id: string, fileContent: string): RelatedData {
  const { data, content } = matter(fileContent)
  const cleanContent = content.trim()
  const title =
    typeof data.title === 'string' && data.title.trim() ? data.title.trim() : id

  return {
    id,
    title,
    content: cleanContent,
    links: extractRelatedLinks(cleanContent),
    frontmatter: data as Record<string, string>
  }
}

export function readRelated(id: string): RelatedData | undefined {
  const filePath = join(resolve(contentRoot, 'related'), `${id}.md`)

  if (!existsSync(filePath)) return undefined

  try {
    return parseRelated(id, readFileSync(filePath, 'utf-8'))
  } catch {
    return undefined
  }
}

let relatedCache: RelatedData[] | null = null

export function loadRelated(): RelatedData[] {
  if (relatedCache) return relatedCache

  const relatedDir = resolve(contentRoot, 'related')
  const related: RelatedData[] = []

  try {
    const files = readdirSync(relatedDir).filter((file) => file.endsWith('.md'))

    for (const file of files) {
      const filePath = join(relatedDir, file)
      const fileContent = readFileSync(filePath, 'utf-8')
      related.push(parseRelated(basename(file, '.md'), fileContent))
    }
  } catch (error) {
    console.warn('Failed to load related:', error)
  }

  relatedCache = related
  return related
}

export function getRelated(id: string): RelatedData | undefined {
  return loadRelated().find((related) => related.id === id)
}
