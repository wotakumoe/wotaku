<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts" generic="T extends SegmentValue">
import { SegmentedControl } from '@/theme/components/ui'
import type { SegmentInput, SegmentValue } from '@/theme/components/ui/segmented-control'

import SettingsField from './SettingsField.vue'

defineProps<{
  title: string
  items: SegmentInput<T>[]
  icon?: string
  help?: string
}>()

const model = defineModel<T>({ required: true })
</script>

<template>
  <SettingsField :title="title" :icon="icon" :help="help">
    <template v-if="$slots['help-extra']" #help-extra>
      <slot name="help-extra" />
    </template>
    <template #default="{ labelledby }">
      <SegmentedControl v-model="model" :items="items" :aria-labelledby="labelledby" />
    </template>
  </SettingsField>
</template>
