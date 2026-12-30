<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { WotakuVerticalTransition } from '@/theme/components/ui'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import {
  goToTopProgressPreview,
  normalizeGoToTopProgress
} from '../../shared/go-to-top-preview'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'
import SettingsSliderField from './SettingsSliderField.vue'

const { goToTop, goToTopProgress, goToTopEnabled } = useMobileNavigation()
const progressDraft = ref<number | null>(null)

const progressValue = computed({
  get: () => progressDraft.value ?? normalizeGoToTopProgress(goToTopProgress.value),
  set: (value) => {
    const next = normalizeGoToTopProgress(value)
    progressDraft.value = next
    goToTopProgressPreview.value = next
  }
})

const commitProgress = (value: number) => {
  goToTopProgress.value = normalizeGoToTopProgress(value)
  progressDraft.value = null
  goToTopProgressPreview.value = null
}

const cancelProgress = () => {
  progressDraft.value = null
  goToTopProgressPreview.value = null
}

watch(goToTop, (enabled) => {
  if (enabled === 'off') cancelProgress()
})

onBeforeUnmount(cancelProgress)
</script>

<template>
  <div select-none>
    <SettingsSegmentedField
      v-model="goToTop"
      title="Go to Top"
      icon="i-hugeicons:arrow-up-02 text-[20px]"
      help="Shows a back-to-top button on the right side of the screen once you scroll down."
      :items="ON_OFF_OPTIONS"
    />
    <WotakuVerticalTransition :duration="200">
      <div v-show="goToTopEnabled" class="settings-subfield">
        <SettingsSliderField
          v-model="progressValue"
          title="Show Arrow at"
          icon="i-hugeicons:arrow-up-wide-narrow"
          help="How far down the page you need to scroll, as a percentage of the page, before the button appears."
          :min="1"
          :max="100"
          :step="1"
          unit="%"
          @change="commitProgress"
          @cancel="cancelProgress"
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
