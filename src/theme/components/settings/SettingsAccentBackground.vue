<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { WotakuVerticalTransition } from '@/theme/components/ui'
import { useStorage } from '@vueuse/core'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { accentBgStrengthPreview } from '../../shared/accent-preview'
import { AccentBgStorageKey, AccentBgStrengthStorageKey } from '../../shared/constants'
import { BOOLEAN_ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'
import SettingsSliderField from './SettingsSliderField.vue'

const accentBg = useStorage(AccentBgStorageKey, false)
const strengthStorageValue = useStorage(AccentBgStrengthStorageKey, 60)
const strengthDraft = ref<number | null>(null)

const clampStrength = (value: unknown) => {
  const parsed = Number.parseInt(String(value))
  if (!Number.isFinite(parsed)) return 60
  return Math.min(100, Math.max(1, Math.round(parsed)))
}

const strengthValue = computed({
  get: () => strengthDraft.value ?? clampStrength(strengthStorageValue.value),
  set: (value) => {
    const next = clampStrength(value)
    strengthDraft.value = next
    accentBgStrengthPreview.value = next
  }
})

const commitStrength = (value: number) => {
  const next = clampStrength(value)
  strengthStorageValue.value = next
  strengthDraft.value = null
  accentBgStrengthPreview.value = null
}

const cancelStrength = () => {
  strengthDraft.value = null
  accentBgStrengthPreview.value = null
}

watch(accentBg, (enabled) => {
  if (!enabled) cancelStrength()
})

onBeforeUnmount(cancelStrength)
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
      <div v-show="accentBg" class="settings-subfield">
        <SettingsSliderField
          v-model="strengthValue"
          title="Tint Intensity"
          icon="i-hugeicons:chart-no-axes-column-increasing"
          help="How strongly the accent color tints the background."
          :min="1"
          :max="100"
          :step="1"
          unit="%"
          @change="commitStrength"
          @cancel="cancelStrength"
        />
      </div>
    </WotakuVerticalTransition>
  </div>
</template>

<style scoped>
.settings-subfield {
  margin-top: var(--settings-panel-gap, 8px);
}
</style>
