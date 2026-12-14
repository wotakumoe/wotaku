/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useMediaQuery, useMounted, useStorage } from '@vueuse/core'
import { computed } from 'vue'

export function useMobileNavigation() {
  const mobile = useMediaQuery('(max-width: 767px)')
  const mounted = useMounted()
  const tabs = useStorage('preference-mobile-menu-tabs', false)
  const pinned = useStorage('preference-mobile-nav-pinned', false)
  const floating = useStorage('preference-mobile-nav-floating', true)
  const island = computed(() => mounted.value && mobile.value)

  return { mobile, mounted, tabs, pinned, floating, island }
}
