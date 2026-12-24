<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { WotakuInputHighlight } from '@/theme/components/ui'
import { ref, useId } from 'vue'

import MenuHelp from './SettingsMenuHelp.vue'
import MenuTitle from './SettingsMenuTitle.vue'

defineProps<{
  title: string
  help?: string
  icon?: string
}>()

const titleId = useId()
const menuTitleElementRef = ref<HTMLDivElement>()
const isMenuHelpPoppedUp = ref(false)
</script>

<template>
  <div class="settings-field">
    <div ref="menuTitleElementRef" relative flex items-center>
      <MenuTitle :id="titleId" :title="title" flex="1" pr-4>
        <template #icon>
          <span v-if="icon" :class="icon" mr-1 aria-hidden="true" />
        </template>
      </MenuTitle>
      <slot name="title-extra" />
      <MenuHelp
        v-if="help || $slots.help || $slots['help-extra']"
        v-model:is-popped-up="isMenuHelpPoppedUp"
        :menu-title-element-ref="menuTitleElementRef"
      >
        <slot name="help">
          <h4 text-md mb-1 font-semibold>{{ title }}</h4>
          <p v-if="help" text="sm" mb-2 max-w-100>{{ help }}</p>
          <slot name="help-extra" />
        </slot>
      </MenuHelp>
    </div>
    <WotakuInputHighlight :active="isMenuHelpPoppedUp" class="rounded-md">
      <slot :labelledby="titleId" />
    </WotakuInputHighlight>
  </div>
</template>

<style scoped>
.settings-field {
  display: grid;
  gap: 8px;
  min-width: 0;
}
</style>
