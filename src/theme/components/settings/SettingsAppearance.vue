<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useData } from '@/theme/shared/client'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { appearancePreference, site } = useData()
const options = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'auto', label: 'Device' }
]
</script>

<template>
  <SettingsSegmentedField
    v-if="
      site.appearance &&
      site.appearance !== 'force-dark' &&
      site.appearance !== 'force-auto'
    "
    v-model="appearancePreference"
    title="Theme"
    icon="i-hugeicons:sun-moon"
    help="Device follows your system or browser appearance."
    :items="options"
  />
</template>
