<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import {
  SegmentedControl,
  WotakuInputHighlight,
  WotakuVerticalTransition
} from '@/theme/components/ui'
import { ArrowUp } from 'lucide-vue-next'
import { ref } from 'vue'

import MenuHelp from './SettingsMenuHelp.vue'
import MenuTitle from './SettingsMenuTitle.vue'

import { useMobileNavigation } from '../../composables/use-mobile-navigation'

const menuTitleElementRef = ref<HTMLDivElement>()
const isMenuHelpPoppedUp = ref(false)
const progressTitleElementRef = ref<HTMLDivElement>()
const isProgressHelpPoppedUp = ref(false)

const { goToTop, goToTopProgress, goToTopEnabled } = useMobileNavigation()

const fieldOptions = [
  { value: 'on', label: 'On', ariaLabel: 'On' },
  { value: 'off', label: 'Off', ariaLabel: 'Off' }
]

const progressOptions = [20, 40, 60, 80, 100].map((v) => ({
  value: v,
  label: String(v),
  ariaLabel: `${v}%`,
  title: `${v}%`
}))
</script>

<template>
  <div select-none>
    <div space-y-2>
      <div ref="menuTitleElementRef" relative flex items-center>
        <MenuTitle title="Go to Top" aria-label="Go to Top" flex="1" pr-4>
          <template #icon>
            <ArrowUp :size="20" class="mr-1" aria-hidden="true" />
          </template>
        </MenuTitle>
        <MenuHelp
          v-model:is-popped-up="isMenuHelpPoppedUp"
          :menu-title-element-ref="menuTitleElementRef"
        >
          <h4 text-md mb-1 font-semibold>Go to Top</h4>
          <p text="sm" mb-2 max-w-100>
            Shows a back-to-top button on the right side of the screen once you scroll
            down on mobile.
          </p>
        </MenuHelp>
      </div>
      <WotakuInputHighlight :active="isMenuHelpPoppedUp" class="rounded-md">
        <SegmentedControl
          v-model="goToTop"
          :items="fieldOptions"
          aria-label="Go to Top"
        />
      </WotakuInputHighlight>
    </div>
    <WotakuVerticalTransition :duration="200">
      <div v-show="goToTopEnabled" mt-5 space-y-2>
        <div ref="progressTitleElementRef" relative flex items-center>
          <MenuTitle title="Show Arrow at" aria-label="Show Arrow at" flex="1" pr-4>
            <template #icon>
              <span i-lucide:arrow-up-wide-narrow mr-1 aria-hidden="true" />
            </template>
          </MenuTitle>
          <MenuHelp
            v-model:is-popped-up="isProgressHelpPoppedUp"
            :menu-title-element-ref="progressTitleElementRef"
          >
            <h4 text-md mb-1 font-semibold>Show Arrow at</h4>
            <p text="sm" mb-2 max-w-100>
              How far down the page you need to scroll, as a percentage of the page,
              before the button appears.
            </p>
          </MenuHelp>
        </div>
        <WotakuInputHighlight :active="isProgressHelpPoppedUp" class="rounded-md">
          <SegmentedControl
            v-model="goToTopProgress"
            :items="progressOptions"
            aria-label="Show Arrow at"
          />
        </WotakuInputHighlight>
      </div>
    </WotakuVerticalTransition>
  </div>
</template>
