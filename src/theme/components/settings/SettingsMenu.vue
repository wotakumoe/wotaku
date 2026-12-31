<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type { NavActionsPlacement } from '../../shared/nav-actions'
import { useMounted } from '@vueuse/core'
import { TabsIndicator } from '@/theme/components/ui'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { ref } from 'vue'

import AccentBackground from './SettingsAccentBackground.vue'
import AccentColor from './SettingsAccentColor.vue'
import Appearance from './SettingsAppearance.vue'
import SettingsBackup from './SettingsBackup.vue'
import Bookmarks from './SettingsBookmarks.vue'
import CompactBar from './SettingsCompactBar.vue'
import CompactTable from './SettingsCompactTable.vue'
import Effects from './SettingsEffects.vue'
import Favicons from './SettingsFavicons.vue'
import SettingsFlyout from './SettingsFlyout.vue'
import GoToTop from './SettingsGoToTop.vue'
import TableStriped from './SettingsTableStriped.vue'

const props = withDefaults(
  defineProps<{
    placement?: NavActionsPlacement
  }>(),
  { placement: 'navbar' }
)

const mounted = useMounted()
const activeTab = ref('look')
const menuEl = ref<HTMLElement>()

function onTabChange() {
  menuEl.value?.closest<HTMLElement>('.WotakuMenu')?.scrollTo({ top: 0 })
}
</script>

<template>
  <SettingsFlyout class="settings-menu settings-menu-flyout" :placement="props.placement">
    <div v-if="mounted" ref="menuEl" aria-label="Settings" class="min-w-64 p-2">
      <TabsRoot v-model="activeTab" @update:model-value="onTabChange">
        <TabsList class="settings-menu-tabs" aria-label="Settings sections">
          <TabsIndicator />
          <TabsTrigger value="look">
            <span
              class="i-hugeicons:paintbrush-vertical settings-menu-tab-icon"
              aria-hidden="true"
            />
            <span>Look</span>
          </TabsTrigger>
          <TabsTrigger value="layout">
            <span
              class="i-hugeicons:layout-3-column settings-menu-tab-icon"
              aria-hidden="true"
            />
            <span>Layout</span>
          </TabsTrigger>
          <TabsTrigger value="others">
            <span
              class="i-hugeicons:shelving-unit settings-menu-tab-icon"
              aria-hidden="true"
            />
            <span>Others</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="look" class="settings-menu-tab-panel">
          <AccentBackground />
          <AccentColor />
          <Favicons />
          <Appearance />
        </TabsContent>
        <TabsContent value="layout" class="settings-menu-tab-panel">
          <TableStriped />
          <Bookmarks />
          <CompactTable />
          <CompactBar />
        </TabsContent>
        <TabsContent value="others" class="settings-menu-tab-panel">
          <Effects />
          <GoToTop />
          <SettingsBackup />
        </TabsContent>
      </TabsRoot>
    </div>
  </SettingsFlyout>
</template>

<style>
.settings-menu-flyout {
  display: none;
  transition: background-color 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

@media (min-width: 960px) {
  .settings-menu-flyout {
    display: flex;
    align-items: center;
  }
}
</style>

<style scoped>
.settings-menu-tabs {
  position: relative;
  display: flex;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--wotaku-c-divider);
}
.settings-menu-tabs :deep([role='tab']) {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  min-height: 36px;
  padding: 0 4px;
  color: var(--wotaku-c-text-2);
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
}
.settings-menu-tabs :deep([role='tab'][data-state='active']) {
  color: var(--wotaku-c-text-1);
}
.settings-menu-tabs :deep([role='tab']:focus-visible) {
  border-radius: 6px;
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: -2px;
}
@media (hover: hover) {
  .settings-menu-tabs :deep([role='tab']:not([data-state='active']):hover) {
    color: var(--wotaku-c-text-1);
  }
}
.settings-menu-tab-icon {
  flex: none;
  width: 15px;
  height: 15px;
}
.settings-menu-tab-panel {
  --settings-panel-gap: 8px;
  display: grid;
  gap: var(--settings-panel-gap);
}
</style>
