<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { reactive } from 'vue'
import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import SettingsSegmentedField from './SettingsSegmentedField.vue'

const { mobile, tabs, pinned, floating } = useMobileNavigation()
interface NavOption {
  value: boolean
  label: string
  description: string
  ariaLabel?: string
}
const layouts: NavOption[] = [
  {
    value: false,
    label: 'Combined',
    description: 'Show page headings within All pages. Open Settings with the gear.'
  },
  {
    value: true,
    label: 'Tabs',
    description:
      'Separate site links and page headings into All pages and On this page tabs. Open Settings with the gear.'
  }
]
const pinOptions: NavOption[] = [
  {
    value: true,
    label: 'On',
    description: 'The navbar stays pinned in place while you scroll.',
    ariaLabel: 'Pin Navbar On'
  },
  {
    value: false,
    label: 'Off',
    description:
      'The navbar slides away while you scroll down and comes back when you scroll up.',
    ariaLabel: 'Pin Navbar Off'
  }
]
const floatingOptions: NavOption[] = [
  {
    value: true,
    label: 'On',
    description:
      'The controls sit in a compact floating pill above the bottom edge of the screen.',
    ariaLabel: 'Floating Navbar On'
  },
  {
    value: false,
    label: 'Off',
    description:
      'The controls become a full-width bottom bar with evenly spaced buttons.',
    ariaLabel: 'Floating Navbar Off'
  }
]
const groups = reactive([
  {
    title: 'Floating Navbar',
    icon: 'i-lucide:square-padding-bottom',
    value: floating,
    options: floatingOptions
  },
  {
    title: 'Navigation Layout',
    icon: 'i-lucide:columns-2',
    value: tabs,
    options: layouts
  },
  {
    title: 'Pin Navbar',
    icon: 'i-lucide:pin',
    value: pinned,
    options: pinOptions
  }
])
</script>

<template>
  <section
    v-if="mobile"
    class="settings-mobile-navigation"
    aria-label="Mobile navigation"
  >
    <SettingsSegmentedField
      v-for="group in groups"
      :key="group.title"
      v-model="group.value"
      :title="group.title"
      :icon="group.icon"
      :items="group.options"
    >
      <template #help-extra>
        <p v-for="option in group.options" :key="option.label" text-sm mb-2>
          <strong>{{ option.label }}:</strong> {{ option.description }}
        </p>
      </template>
    </SettingsSegmentedField>
  </section>
</template>

<style scoped>
.settings-mobile-navigation {
  display: grid;
  gap: 20px;
  color: var(--wotaku-c-text-1);
}
</style>
