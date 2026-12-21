<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useCompactBar } from '../../composables/use-compact-bar'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { compactBar } = useCompactBar()
</script>

<template>
  <SettingsSegmentedField
    v-model="compactBar"
    title="Compact Bar"
    icon="i-hugeicons:panel-left"
    help="Collapses the sidebar into an icon rail."
    :items="ON_OFF_OPTIONS"
  />
</template>
