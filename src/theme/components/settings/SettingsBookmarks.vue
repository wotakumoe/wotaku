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
import { computed, ref } from 'vue'

import MenuHelp from './SettingsMenuHelp.vue'
import MenuTitle from './SettingsMenuTitle.vue'

import { useBookmarks } from '../../composables/use-bookmarks'

const menuTitleElementRef = ref<HTMLDivElement>()
const isMenuHelpPoppedUp = ref(false)

const { enabledPref: bookmarks } = useBookmarks()

const fieldOptions = computed(() => [
  {
    value: 'on',
    title: 'On',
    ariaLabel: 'On',
    text: 'ON',
    name: 'Bookmarks'
  },
  {
    value: 'off',
    title: 'Off',
    ariaLabel: 'Off',
    text: 'OFF',
    name: 'Bookmarks'
  }
])
</script>

<template>
  <div space-y-2 role="radiogroup">
    <div ref="menuTitleElementRef" relative flex items-center>
      <MenuTitle title="Bookmarks" aria-label="Bookmarks" flex="1" pr-4>
        <template #icon>
          <span i-lucide:bookmark mr-1 aria-hidden="true" />
        </template>
      </MenuTitle>
      <MenuHelp
        v-model:is-popped-up="isMenuHelpPoppedUp"
        :menu-title-element-ref="menuTitleElementRef"
      >
        <h4 text-md mb-1 font-semibold>Bookmarks</h4>
        <p text="sm" mb-2 max-w-100>
          Shows the bookmarks button in the navbar and the bookmark controls in the “On
          this page” outline.
        </p>
      </MenuHelp>
    </div>
    <WotakuInputHighlight :active="isMenuHelpPoppedUp" class="rounded-md">
      <WotakuInputHorizontalRadioGroup
        v-model="bookmarks"
        bg="$wotaku-menu-background-color"
        text="sm $wotaku-menu-text-color"
        :options="fieldOptions"
      />
    </WotakuInputHighlight>
  </div>
</template>
