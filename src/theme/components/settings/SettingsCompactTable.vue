<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useCompactTable } from '../../composables/use-compact-table'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { compactTable } = useCompactTable()
</script>

<template>
  <SettingsSegmentedField
    v-model="compactTable"
    title="Compact table"
    icon="i-hugeicons:rows-4"
    help="Forces every table to use its content width instead of stretching to the page width."
    :items="ON_OFF_OPTIONS"
  />
</template>
