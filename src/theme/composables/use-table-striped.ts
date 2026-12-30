/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useStorage } from '@vueuse/core'
import { computed } from 'vue'

import { TableStripedStorageKey } from '../shared/constants'

export function useTableStriped() {
  // Read on mount to match SSR; the head script applies the class before paint.
  const tableStriped = useStorage(TableStripedStorageKey, 'off', undefined, {
    initOnMounted: true,
    writeDefaults: false
  })
  const tableStripedEnabled = computed(() => tableStriped.value === 'on')

  return { tableStriped, tableStripedEnabled }
}
