/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useMediaQuery, useMounted, useStorage } from '@vueuse/core'
import { computed } from 'vue'

import { GoToTopEnabledKey, GoToTopProgressKey } from '../shared/constants'
import {
  goToTopProgressPreview,
  normalizeGoToTopProgress
} from '../shared/go-to-top-preview'

export function useMobileNavigation() {
  // The bottom island navigation is used on phones and tablets alike.
  const mobile = useMediaQuery('(max-width: 959px)')
  const mounted = useMounted()
  const tabs = useStorage('preference-mobile-menu-tabs', true)
  const pinned = useStorage('preference-mobile-nav-pinned', false)
  const floating = useStorage('preference-mobile-nav-floating', true)
  const goToTop = useStorage(GoToTopEnabledKey, 'on')
  const goToTopProgress = useStorage(GoToTopProgressKey, 40)
  const goToTopEnabled = computed(() => goToTop.value !== 'off')
  const goToTopProgressValue = computed(() =>
    normalizeGoToTopProgress(goToTopProgressPreview.value ?? goToTopProgress.value)
  )
  const island = computed(() => mounted.value && mobile.value)

  return {
    mobile,
    mounted,
    tabs,
    pinned,
    floating,
    goToTop,
    goToTopProgress,
    goToTopProgressValue,
    goToTopEnabled,
    island
  }
}
