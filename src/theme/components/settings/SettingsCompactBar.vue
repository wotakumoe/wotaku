<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { WotakuVerticalTransition } from '@/theme/components/ui'
import { onMounted, ref } from 'vue'

import { useCompactBar } from '../../composables/use-compact-bar'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { compactBarMode, compactBarFloatEnabled, compactBarPinned } = useCompactBar()
const ready = ref(false)
const options = [
  { value: 'classic', label: 'Classic' },
  { value: 'compact', label: 'Compact' },
  { value: 'float', label: 'Float' }
]

// Wait for the stored value before mounting the transition.
onMounted(() => {
  ready.value = true
})
</script>

<template>
  <div>
    <SettingsSegmentedField
      v-model="compactBarMode"
      title="Sidebar Style"
      icon="i-hugeicons:panel-left"
      help="Choose how your sidebar looks."
      :items="options"
    />
    <WotakuVerticalTransition v-if="ready" :duration="200">
      <div v-show="compactBarFloatEnabled" class="settings-subfield">
        <SettingsSegmentedField
          v-model="compactBarPinned"
          title="Pin Sidebar"
          icon="i-hugeicons:pin"
          help="Keep the floating sidebar always visible."
          :items="ON_OFF_OPTIONS"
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
