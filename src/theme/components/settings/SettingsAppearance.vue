<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { SegmentedControl } from '@/theme/components/ui'
import { useData } from '@/theme/shared/client'

const { appearancePreference, site } = useData()
const options = [
  { value: 'dark', label: 'Dark', ariaLabel: 'Dark' },
  { value: 'light', label: 'Light', ariaLabel: 'Light' },
  { value: 'auto', label: 'Device', ariaLabel: 'Device' }
]
</script>

<template>
  <fieldset
    v-if="
      site.appearance &&
      site.appearance !== 'force-dark' &&
      site.appearance !== 'force-auto'
    "
    class="settings-appearance"
  >
    <legend>
      <span i-lucide:sun-moon mr-1 aria-hidden="true" />
      Theme
    </legend>
    <SegmentedControl
      v-model="appearancePreference"
      :items="options"
      aria-label="Theme"
    />
  </fieldset>
</template>

<style scoped>
.settings-appearance {
  display: grid;
  gap: 8px;
  min-width: 0;
  border: 0;
  padding: 0;
  margin: 0;
}
legend {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
  padding: 0;
  color: var(--wotaku-c-text-1);
  font-size: 1rem;
  line-height: 1.4;
  font-weight: 600;
}
</style>
