<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { Slider } from '@/theme/components/ui'

import SettingsField from './SettingsField.vue'

const props = withDefaults(
  defineProps<{
    title: string
    icon?: string
    help?: string
    min?: number
    max?: number
    step?: number
    unit?: string
  }>(),
  {
    icon: undefined,
    help: undefined,
    min: 0,
    max: 100,
    step: 1,
    unit: ''
  }
)

const model = defineModel<number>({ required: true })

const emit = defineEmits<{
  change: [value: number]
  cancel: []
}>()
</script>

<template>
  <SettingsField :title="title" :icon="icon" :help="help">
    <template #title-extra>
      <span class="settings-slider-field__value" aria-hidden="true">
        {{ model }}{{ props.unit }}
      </span>
    </template>
    <template #default="{ labelledby }">
      <Slider
        v-model="model"
        :min="min"
        :max="max"
        :step="step"
        :value-text="`${model}${props.unit}`"
        :aria-labelledby="labelledby"
        @change="emit('change', $event)"
        @cancel="emit('cancel')"
      />
    </template>
  </SettingsField>
</template>

<style scoped>
.settings-slider-field__value {
  margin-right: 0.25rem;
  color: var(--wotaku-menu-text-color, var(--wotaku-c-text-1));
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}
</style>
