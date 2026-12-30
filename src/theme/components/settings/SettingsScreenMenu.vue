<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import { TabsIndicator } from '@/theme/components/ui'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { ref } from 'vue'

import Appearance from './SettingsAppearance.vue'
import SettingsBackup from './SettingsBackup.vue'
import AccentBackground from './SettingsAccentBackground.vue'
import AccentColor from './SettingsAccentColor.vue'
import Bookmarks from './SettingsBookmarks.vue'
import CompactTable from './SettingsCompactTable.vue'
import Effects from './SettingsEffects.vue'
import Favicons from './SettingsFavicons.vue'
import GoToTop from './SettingsGoToTop.vue'
import MobileNavigationPreferences from './SettingsMobileNavigation.vue'
import TableStriped from './SettingsTableStriped.vue'

const mounted = useMounted()
const activeTab = ref('theme')
const menuEl = ref<HTMLElement>()

// Each tab starts at the top so a scrolled panel doesn't leak into the next.
function onTabChange() {
  menuEl.value?.closest<HTMLElement>('.mobile-sheet-body')?.scrollTo({ top: 0 })
}
</script>

<template>
  <div v-if="mounted" ref="menuEl" class="settings-menu">
    <TabsRoot v-model="activeTab" @update:model-value="onTabChange">
      <TabsList class="settings-tabs" aria-label="Settings sections">
        <TabsIndicator />
        <TabsTrigger value="theme">
          <span i-hugeicons:paintbrush-vertical aria-hidden="true" />
          <span>Look</span>
        </TabsTrigger>
        <TabsTrigger value="layout">
          <span i-hugeicons:gallery-thumbnails aria-hidden="true" />
          <span>Layout</span>
        </TabsTrigger>
        <TabsTrigger value="others">
          <span i-hugeicons:shelving-unit aria-hidden="true" />
          <span>Others</span>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="theme" class="settings-tab-panel">
        <AccentBackground />
        <AccentColor />
        <Favicons />
        <Appearance />
      </TabsContent>
      <TabsContent value="layout" class="settings-tab-panel">
        <TableStriped />
        <Bookmarks />
        <CompactTable />
        <MobileNavigationPreferences />
      </TabsContent>
      <TabsContent value="others" class="settings-tab-panel">
        <Effects />
        <GoToTop />
        <SettingsBackup />
      </TabsContent>
    </TabsRoot>
  </div>
</template>

<style scoped>
.settings-tabs {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  margin: 0 -20px 20px;
  padding: 0 20px;
  border-bottom: 1px solid var(--wotaku-c-divider);
  background: var(--wotaku-sidebar-bg-color);
}
.settings-tabs :deep([role='tab']) {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  min-height: 44px;
  padding: 0 4px;
  color: var(--wotaku-c-text-2);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.4;
  text-align: center;
}
.settings-tabs :deep([role='tab'][data-state='active']) {
  color: var(--wotaku-c-text-1);
}
/* Keep a strip of sheet background under the sticky tabs so scrolled panels
   never sit flush against the underline. */
.settings-tabs::after {
  content: '';
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  height: 12px;
  background: var(--wotaku-sidebar-bg-color);
  pointer-events: none;
}
.settings-tabs :deep([role='tab']:focus-visible) {
  border-radius: 6px;
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: -2px;
}
@media (hover: hover) {
  .settings-tabs :deep([role='tab']:not([data-state='active']):hover) {
    color: var(--wotaku-c-text-1);
  }
}
.settings-tab-panel {
  --settings-panel-gap: 20px;
  display: grid;
  gap: var(--settings-panel-gap);
}
</style>
