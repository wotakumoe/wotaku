<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { SegmentedControl, WotakuInputHighlight } from '@/theme/components/ui'
import { computed, ref } from 'vue'
import MenuHelp from '../settings/SettingsMenuHelp.vue'
import MenuTitle from '../settings/SettingsMenuTitle.vue'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const menuTitleElementRef = ref<HTMLDivElement>()
const isMenuHelpPoppedUp = ref(false)

const options = [
  {
    value: 'on',
    label: 'ON',
    title: 'On',
    ariaLabel: 'On'
  },
  {
    value: 'off',
    label: 'OFF',
    title: 'Off',
    ariaLabel: 'Off'
  }
]

const showUpdated = computed({
  get: () => (props.modelValue ? 'on' : 'off'),
  set: (value: string) => emit('update:modelValue', value === 'on')
})
</script>

<template>
  <div class="ext-updated-filter">
    <div ref="menuTitleElementRef" relative flex items-center mb-2>
      <MenuTitle title="Show last updated" aria-label="Show last updated" flex="1" pr-4>
        <template #icon>
          <span i-lucide:clock-fading mr-1 aria-hidden="true" />
        </template>
      </MenuTitle>
      <MenuHelp
        v-model:is-popped-up="isMenuHelpPoppedUp"
        :menu-title-element-ref="menuTitleElementRef"
      >
        <h4 text-md mb-1 font-semibold>Show Last Updated</h4>
        <p text="sm" mb-2 max-w-100>
          Shows how long ago each repository was last updated, in hours or days.
        </p>
      </MenuHelp>
    </div>
    <WotakuInputHighlight :active="isMenuHelpPoppedUp" class="rounded-md">
      <SegmentedControl
        v-model="showUpdated"
        :items="options"
        aria-label="Show last updated"
      />
    </WotakuInputHighlight>
  </div>
</template>
