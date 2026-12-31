/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useStorage } from '@vueuse/core'
import { computed } from 'vue'

import {
  CompactBarFloatStorageKey,
  CompactBarPinnedStorageKey,
  CompactBarStorageKey
} from '../shared/constants'

export type CompactBarMode = 'classic' | 'compact' | 'float'

export function useCompactBar() {
  // Read on mount to match SSR; the head script applies classes before paint.
  const compactBar = useStorage(CompactBarStorageKey, 'off', undefined, {
    initOnMounted: true,
    flush: 'sync'
  })
  const compactBarFloat = useStorage(CompactBarFloatStorageKey, 'off', undefined, {
    initOnMounted: true,
    flush: 'sync'
  })
  const compactBarPinned = useStorage(CompactBarPinnedStorageKey, 'off', undefined, {
    initOnMounted: true,
    flush: 'sync'
  })
  const compactBarEnabled = computed(() => compactBar.value === 'on')
  const compactBarFloatEnabled = computed(
    () => compactBarEnabled.value && compactBarFloat.value === 'on'
  )
  const compactBarPinnedEnabled = computed(() => compactBarPinned.value === 'on')
  const compactBarMode = computed<CompactBarMode>({
    get() {
      if (!compactBarEnabled.value) return 'classic'
      return compactBarFloatEnabled.value ? 'float' : 'compact'
    },
    set(mode) {
      compactBar.value = mode === 'classic' ? 'off' : 'on'
      compactBarFloat.value = mode === 'float' ? 'on' : 'off'
    }
  })

  return {
    compactBar,
    compactBarEnabled,
    compactBarFloat,
    compactBarFloatEnabled,
    compactBarPinned,
    compactBarPinnedEnabled,
    compactBarMode
  }
}
