/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export const LIBRARY_SIZES_URL = 'https://library-sizes.duckling.workers.dev/'

export interface LibrarySizeEntry {
  size: string
  updated: string
}

export type LibrarySizeSection = Record<string, LibrarySizeEntry>

export interface LibrarySizes {
  anime?: LibrarySizeSection
  manga?: LibrarySizeSection
  donghua?: LibrarySizeSection
  raw?: LibrarySizeSection
}

export type LibrarySizeMap = Map<string, string>

const SECTION_ORDER = ['raw', 'manga', 'anime', 'donghua'] as const

export function normalizeLibrarySizeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export function isLibrarySizes(value: unknown): value is LibrarySizes {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false

  const record = value as Record<string, unknown>

  return SECTION_ORDER.every((section) => {
    const entries = record[section]
    return (
      entries === undefined ||
      (entries !== null && typeof entries === 'object' && !Array.isArray(entries))
    )
  })
}

export function createLibrarySizeMap(
  data: LibrarySizes | null | undefined
): LibrarySizeMap {
  const map: LibrarySizeMap = new Map()

  if (!data) return map

  for (const sectionName of SECTION_ORDER) {
    const section = data[sectionName]

    if (!section) continue

    for (const [site, entry] of Object.entries(section)) {
      const key = normalizeLibrarySizeName(site)

      if (!key || map.has(key)) continue
      if (typeof entry?.size === 'string') map.set(key, entry.size)
    }
  }

  return map
}

export function lookupLibrarySize(
  sizes: LibrarySizeMap | null | undefined,
  name: string
): string {
  return sizes?.get(normalizeLibrarySizeName(name)) ?? ''
}
