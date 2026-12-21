<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed } from 'vue'
import { DISPLAY_ON_OFF_OPTIONS } from '../settings/options'
import SettingsSegmentedField from '../settings/SettingsSegmentedField.vue'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const showUpdated = computed({
  get: () => (props.modelValue ? 'on' : 'off'),
  set: (value: string) => emit('update:modelValue', value === 'on')
})
</script>

<template>
  <SettingsSegmentedField
    v-model="showUpdated"
    title="Show last updated"
    icon="i-hugeicons:clock-fading"
    help="Shows how long ago each repository was last updated, in hours or days."
    :items="DISPLAY_ON_OFF_OPTIONS"
  />
</template>
