/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { ref, shallowRef } from 'vue'
import {
  createLibrarySizeMap,
  isLibrarySizes,
  LIBRARY_SIZES_URL,
  lookupLibrarySize,
  type LibrarySizeMap
} from '../../shared/library-sizes'

const REFRESH_TIMEOUT_MS = 15000

const liveSizes = shallowRef<LibrarySizeMap | null>(null)
const refreshing = ref(false)
const refreshFailed = ref(false)
const updatedAt = ref<number | null>(null)

let pending: Promise<boolean> | null = null

export function getLibrarySize(name: string): string {
  return lookupLibrarySize(liveSizes.value, name)
}

export function refreshLibrarySizes(): Promise<boolean> {
  if (pending) return pending

  refreshing.value = true
  refreshFailed.value = false

  pending = (async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS)

    try {
      const res = await fetch(LIBRARY_SIZES_URL, {
        cache: 'no-store',
        signal: controller.signal,
        headers: { accept: 'application/json' }
      })

      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)

      const data: unknown = await res.json()

      if (!isLibrarySizes(data)) throw new Error('Unexpected response payload')

      liveSizes.value = createLibrarySizeMap(data)
      updatedAt.value = Date.now()
      return true
    } catch {
      refreshFailed.value = true
      return false
    } finally {
      clearTimeout(timer)
      refreshing.value = false
      pending = null
    }
  })()

  return pending
}

export function useLibrarySizes() {
  return {
    refreshing,
    refreshFailed,
    updatedAt,
    refresh: refreshLibrarySizes
  }
}
