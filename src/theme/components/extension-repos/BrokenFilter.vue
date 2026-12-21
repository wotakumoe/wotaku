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

const showBroken = computed({
  get: () => (props.modelValue ? 'on' : 'off'),
  set: (value: string) => emit('update:modelValue', value === 'on')
})
</script>

<template>
  <SettingsSegmentedField
    v-model="showBroken"
    title="Show broken urls"
    icon="i-hugeicons:unlink-02"
    help="Toggles whether entries with a broken source url are shown in the list."
    :items="DISPLAY_ON_OFF_OPTIONS"
  />
</template>
