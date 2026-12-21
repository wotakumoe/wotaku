<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { WotakuVerticalTransition } from '@/theme/components/ui'

import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import { ON_OFF_OPTIONS, PERCENT_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { goToTop, goToTopProgress, goToTopEnabled } = useMobileNavigation()
</script>

<template>
  <div select-none>
    <SettingsSegmentedField
      v-model="goToTop"
      title="Go to Top"
      icon="i-hugeicons:arrow-up-02 text-[20px]"
      help="Shows a back-to-top button on the right side of the screen once you scroll down on mobile."
      :items="ON_OFF_OPTIONS"
    />
    <WotakuVerticalTransition :duration="200">
      <div v-show="goToTopEnabled" mt-5>
        <SettingsSegmentedField
          v-model="goToTopProgress"
          title="Show Arrow at"
          icon="i-hugeicons:arrow-up-wide-narrow"
          help="How far down the page you need to scroll, as a percentage of the page, before the button appears."
          :items="PERCENT_OPTIONS"
        />
      </div>
    </WotakuVerticalTransition>
  </div>
</template>
