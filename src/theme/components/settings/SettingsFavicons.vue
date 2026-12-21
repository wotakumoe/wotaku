<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useFavicons } from '../../composables/use-favicons'
import { ON_OFF_OPTIONS } from './options'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { favicons } = useFavicons()
</script>

<template>
  <SettingsSegmentedField
    v-model="favicons"
    title="Favicons"
    icon="i-hugeicons:globe-02"
    help="Shows favicons beside external links."
    :items="ON_OFF_OPTIONS"
  />
</template>
