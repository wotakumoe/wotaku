/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useMediaQuery } from '@vueuse/core'
import { computed } from 'vue'
import { useCompactBar } from '../use-compact-bar'
import { useLayout } from './layout'

export function useAside() {
  const { hasSidebar } = useLayout()
  const { compactBarEnabled } = useCompactBar()
  const is768 = useMediaQuery('(min-width: 768px)')
  const is960 = useMediaQuery('(min-width: 960px)')
  const is1280 = useMediaQuery('(min-width: 1280px)')

  const isAsideEnabled = computed(() => {
    if (compactBarEnabled.value && is768.value) {
      return true
    }

    if (!is1280.value && !is960.value) {
      return false
    }

    return hasSidebar.value ? is1280.value : is960.value
  })

  return {
    isAsideEnabled
  }
}
