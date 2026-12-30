<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useTableStriped } from '../../composables/use-table-striped'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { tableStriped } = useTableStriped()
</script>

<template>
  <SettingsSegmentedField
    v-model="tableStriped"
    title="Alternating Row Colors"
    icon="i-hugeicons:table-properties"
    help="Gives alternate table rows a softer background color for easier scanning."
    :items="ON_OFF_OPTIONS"
  />
</template>
