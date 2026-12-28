/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  createLibrarySizeMap,
  isLibrarySizes,
  LIBRARY_SIZES_URL,
  type LibrarySizeMap,
  type LibrarySizes
} from '../../shared/library-sizes.ts'
import { repositoryRoot } from '../paths.ts'

const CACHE_PATH = join(repositoryRoot, 'node_modules/.cache/library-sizes/sizes.json')
const FETCH_TIMEOUT_MS = 10000
const CACHE_TTL_MS = 6 * 60 * 60 * 1000

interface CachePayload {
  fetchedAt: number
  data: LibrarySizes
}

let pending: Promise<LibrarySizeMap> | null = null

function readCache(): CachePayload | null {
  if (!existsSync(CACHE_PATH)) return null

  try {
    const parsed: unknown = JSON.parse(readFileSync(CACHE_PATH, 'utf8'))

    if (!parsed || typeof parsed !== 'object') return null

    const payload = parsed as Partial<CachePayload>

    if (typeof payload.fetchedAt !== 'number' || !isLibrarySizes(payload.data)) {
      return null
    }

    return { fetchedAt: payload.fetchedAt, data: payload.data }
  } catch {
    return null
  }
}

function writeCache(data: LibrarySizes) {
  try {
    mkdirSync(dirname(CACHE_PATH), { recursive: true })
    const tmp = `${CACHE_PATH}.${process.pid}.tmp`
    const payload: CachePayload = { fetchedAt: Date.now(), data }
    writeFileSync(tmp, JSON.stringify(payload))
    renameSync(tmp, CACHE_PATH)
  } catch {
    // Cache is best effort; builds still work without it.
  }
}

async function fetchLibrarySizes(): Promise<LibrarySizes> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    const res = await fetch(LIBRARY_SIZES_URL, {
      signal: controller.signal,
      headers: { accept: 'application/json' }
    })

    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)

    const json: unknown = await res.json()

    if (!isLibrarySizes(json)) throw new Error('Unexpected response payload')

    return json
  } finally {
    clearTimeout(timer)
  }
}

async function load(): Promise<LibrarySizeMap> {
  // Keep test compilation independent of network state and cache contents.
  if (process.env.VITEST || process.env.NODE_ENV === 'test') return new Map()

  const cached = readCache()

  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return createLibrarySizeMap(cached.data)
  }

  try {
    const data = await fetchLibrarySizes()
    writeCache(data)
    return createLibrarySizeMap(data)
  } catch (err) {
    console.warn(
      `[library-sizes] failed to fetch ${LIBRARY_SIZES_URL}: ${(err as Error).message}`
    )
    return createLibrarySizeMap(cached?.data)
  }
}

export function loadLibrarySizes(): Promise<LibrarySizeMap> {
  pending ??= load()
  return pending
}
