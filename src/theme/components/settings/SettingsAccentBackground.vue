<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { WotakuVerticalTransition } from '@/theme/components/ui'
import { useStorage } from '@vueuse/core'
import { computed } from 'vue'

import { AccentBgStorageKey, AccentBgStrengthStorageKey } from '../../shared/constants'
import { BOOLEAN_ON_OFF_OPTIONS, PERCENT_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const accentBg = useStorage(AccentBgStorageKey, false)
const strengthStorageValue = useStorage(AccentBgStrengthStorageKey, 60)

const strengthValue = computed({
  get: () => {
    const parsed = Number.parseInt(String(strengthStorageValue.value))

    if (Number.isNaN(parsed)) return 60
    // Snap stored values to the nearest preset.
    return Math.round(Math.min(100, Math.max(20, parsed)) / 20) * 20
  },
  set: (val) => {
    strengthStorageValue.value = val
  }
})
</script>

<template>
  <div select-none>
    <SettingsSegmentedField
      v-model="accentBg"
      title="Accent Background"
      icon="i-hugeicons:paint-roller"
      help="Tints backgrounds, surfaces, and text with your accent color."
      :items="BOOLEAN_ON_OFF_OPTIONS"
    />
    <WotakuVerticalTransition :duration="200">
      <div v-show="accentBg" mt-5>
        <SettingsSegmentedField
          v-model="strengthValue"
          title="Tint Intensity"
          icon="i-hugeicons:chart-no-axes-column-increasing"
          help="How strongly the accent color tints the background."
          :items="PERCENT_OPTIONS"
        />
      </div>
    </WotakuVerticalTransition>
  </div>
</template>
