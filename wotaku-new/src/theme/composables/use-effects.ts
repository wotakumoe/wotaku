/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { usePreferredReducedMotion, useStorage } from '@vueuse/core'
import { computed } from 'vue'

import { EffectsStorageKey } from '../shared/constants'

export function useEffects() {
  const effects = useStorage(EffectsStorageKey, 'off')
  const reducedMotion = usePreferredReducedMotion()
  const effectsEnabled = computed(
    () => effects.value === 'on' && reducedMotion.value !== 'reduce'
  )

  return { effects, effectsEnabled }
}
