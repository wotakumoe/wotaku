<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import {
  WotakuInputHighlight,
  WotakuInputHorizontalRadioGroup,
  WotakuVerticalTransition
} from '@/theme/components/ui'
import { useStorage } from '@vueuse/core'
import { computed, ref } from 'vue'

import MenuHelp from './SettingsMenuHelp.vue'
import MenuTitle from './SettingsMenuTitle.vue'

import { AccentBgStorageKey, AccentBgStrengthStorageKey } from '../../shared/constants'

const menuTitleElementRef = ref<HTMLDivElement>()
const isMenuHelpPoppedUp = ref(false)
const intensityTitleElementRef = ref<HTMLDivElement>()
const isIntensityHelpPoppedUp = ref(false)

const accentBg = useStorage(AccentBgStorageKey, false)
const strengthStorageValue = useStorage(AccentBgStrengthStorageKey, 60)

const strengthValue = computed({
  get: () => {
    const parsed = Number.parseInt(String(strengthStorageValue.value))

    if (Number.isNaN(parsed)) return 60
    // Snap stored values to the nearest preset.
    return Math.round(Math.min(100, Math.max(20, parsed)) / 20) * 20
  },
  set: (val) => {
    strengthStorageValue.value = val
  }
})

const fieldOptions = computed(() => [
  {
    value: true,
    title: 'On',
    ariaLabel: 'On',
    text: 'ON',
    name: 'Accent Background Toggle Switch'
  },
  {
    value: false,
    title: 'Off',
    ariaLabel: 'Off',
    text: 'OFF',
    name: 'Accent Background Toggle Switch'
  }
])

const strengthOptions = computed(() =>
  [20, 40, 60, 80, 100].map((v) => ({
    value: v,
    title: `${v}%`,
    ariaLabel: `${v}%`,
    text: `${v}`,
    name: 'Accent Background Strength'
  }))
)
</script>

<template>
  <div select-none role="radiogroup">
    <div space-y-2>
      <div ref="menuTitleElementRef" relative flex items-center>
        <MenuTitle title="Accent Background" aria-label="Accent Background" flex="1" pr-4>
          <template #icon>
            <span i-lucide:paint-roller mr-1 aria-hidden="true" />
          </template>
        </MenuTitle>
        <MenuHelp
          v-model:is-popped-up="isMenuHelpPoppedUp"
          :menu-title-element-ref="menuTitleElementRef"
        >
          <h4 text-md mb-1 font-semibold>Accent Background</h4>
          <p text="sm" mb-2 max-w-100>
            Tints backgrounds, surfaces, and text with your accent color.
          </p>
        </MenuHelp>
      </div>
      <WotakuInputHighlight :active="isMenuHelpPoppedUp" class="rounded-md">
        <WotakuInputHorizontalRadioGroup
          v-model="accentBg"
          bg="$wotaku-menu-background-color"
          text="sm $wotaku-menu-text-color"
          :options="fieldOptions"
        />
      </WotakuInputHighlight>
    </div>
    <WotakuVerticalTransition :duration="200">
      <div v-show="accentBg" mt-5 space-y-2 role="radiogroup">
        <div ref="intensityTitleElementRef" relative flex items-center>
          <MenuTitle title="Tint Intensity" aria-label="Tint Intensity" flex="1" pr-4>
            <template #icon>
              <span i-lucide:chart-no-axes-column-increasing mr-1 aria-hidden="true" />
            </template>
          </MenuTitle>
          <MenuHelp
            v-model:is-popped-up="isIntensityHelpPoppedUp"
            :menu-title-element-ref="intensityTitleElementRef"
          >
            <h4 text-md mb-1 font-semibold>Tint Intensity</h4>
            <p text="sm" mb-2 max-w-100>
              How strongly the accent color tints the background.
            </p>
          </MenuHelp>
        </div>
        <WotakuInputHighlight :active="isIntensityHelpPoppedUp" class="rounded-md">
          <WotakuInputHorizontalRadioGroup
            v-model="strengthValue"
            bg="$wotaku-menu-background-color"
            text="sm $wotaku-menu-text-color"
            :options="strengthOptions"
          />
        </WotakuInputHighlight>
      </div>
    </WotakuVerticalTransition>
  </div>
</template>
