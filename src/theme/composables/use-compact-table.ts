/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useStorage } from '@vueuse/core'
import { computed } from 'vue'

import { CompactTableStorageKey } from '../shared/constants'

export function useCompactTable() {
  // Read on mount to match SSR; the head script applies the class before paint.
  const compactTable = useStorage(CompactTableStorageKey, 'on', undefined, {
    initOnMounted: true
  })
  const compactTableEnabled = computed(() => compactTable.value === 'on')

  return { compactTable, compactTableEnabled }
}
