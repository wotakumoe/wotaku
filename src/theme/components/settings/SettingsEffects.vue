<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useEffects } from '../../composables/use-effects'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { effects } = useEffects()
</script>

<template>
  <SettingsSegmentedField
    v-model="effects"
    title="Effects"
    icon="i-hugeicons:sparkles text-[20px]"
    help="Adds backdrop blur, smooth page transitions, and scaling animations. Keep off for the best performance on slower devices. Your device’s reduced motion setting takes priority."
    :items="ON_OFF_OPTIONS"
  />
</template>
