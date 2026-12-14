<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import {
  WotakuInputHighlight,
  WotakuInputHorizontalRadioGroup
} from '@/theme/components/ui'
import { reactive, useId } from 'vue'
import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import MenuHelp from './SettingsMenuHelp.vue'
import MenuTitle from './SettingsMenuTitle.vue'

const { mobile, tabs, pinned, floating } = useMobileNavigation()
const id = useId()
interface NavOption {
  value: boolean
  title: string
  text: string
  description: string
  ariaLabel: string
}
const layouts: NavOption[] = [
  {
    value: false,
    title: 'Combined',
    text: 'Combined',
    description: 'Show page headings within All pages. Open Settings with the gear.',
    ariaLabel: 'Combined'
  },
  {
    value: true,
    title: 'Tabs',
    text: 'Tabs',
    description:
      'Separate site links and page headings into All pages and On this page tabs. Open Settings with the gear.',
    ariaLabel: 'Tabs'
  }
]
const pinOptions: NavOption[] = [
  {
    value: true,
    title: 'On',
    text: 'ON',
    description: 'The navbar stays pinned in place while you scroll.',
    ariaLabel: 'Pin Navbar On'
  },
  {
    value: false,
    title: 'Off',
    text: 'OFF',
    description:
      'The navbar slides away while you scroll down and comes back when you scroll up.',
    ariaLabel: 'Pin Navbar Off'
  }
]
const floatingOptions: NavOption[] = [
  {
    value: true,
    title: 'On',
    text: 'ON',
    description:
      'The controls sit in a compact floating pill above the bottom edge of the screen.',
    ariaLabel: 'Floating Navbar On'
  },
  {
    value: false,
    title: 'Off',
    text: 'OFF',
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
    options: floatingOptions,
    help: false,
    element: undefined as HTMLDivElement | undefined
  },
  {
    title: 'Navigation Layout',
    icon: 'i-lucide:columns-2',
    value: tabs,
    options: layouts,
    help: false,
    element: undefined as HTMLDivElement | undefined
  },
  {
    title: 'Pin Navbar',
    icon: 'i-lucide:pin',
    value: pinned,
    options: pinOptions,
    help: false,
    element: undefined as HTMLDivElement | undefined
  }
])
</script>

<template>
  <section
    v-if="mobile"
    class="settings-mobile-navigation"
    aria-label="Mobile navigation"
  >
    <template v-for="(group, index) in groups" :key="group.title">
      <div class="settings-mobile-option">
        <div
          :ref="(el) => (group.element = el as HTMLDivElement)"
          relative
          flex
          items-center
        >
          <MenuTitle :id="`${id}-${index}`" :title="group.title" flex="1" pr-4>
            <template #icon
              ><span :class="group.icon" mr-1 aria-hidden="true"
            /></template>
          </MenuTitle>
          <MenuHelp
            v-model:is-popped-up="group.help"
            :menu-title-element-ref="group.element"
          >
            <h4 text-md mb-2 font-semibold>{{ group.title }}</h4>
            <p v-for="option in group.options" :key="option.title" text-sm mb-2>
              <strong>{{ option.title }}:</strong> {{ option.description }}
            </p>
          </MenuHelp>
        </div>
        <WotakuInputHighlight :active="group.help" class="rounded-md">
          <WotakuInputHorizontalRadioGroup
            v-model="group.value"
            :aria-labelledby="`${id}-${index}`"
            bg="$wotaku-menu-background-color"
            text="sm $wotaku-menu-text-color"
            :options="
              group.options.map((option) => ({
                ...option,
                text: option.text,
                ariaLabel: option.ariaLabel,
                name: `${id}-${index}`
              }))
            "
          />
        </WotakuInputHighlight>
      </div>
    </template>
  </section>
</template>

<style scoped>
.settings-mobile-navigation {
  display: grid;
  gap: 20px;
  color: var(--wotaku-c-text-1);
}
.settings-mobile-option {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.settings-mobile-option :deep(.wotaku-ui-input-horizontal-option) {
  min-width: 0;
  padding-inline: 6px;
  white-space: normal;
  text-align: center;
}
</style>
