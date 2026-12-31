<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type { NavActionsPlacement } from '../../shared/nav-actions'
// @ts-ignore
import WotakuSocialLink from '../social/WotakuSocialLink.vue'
import { computed, ref, watch } from 'vue'

import { navActions } from '../../shared/nav-actions'
import { openSearch } from '../../shared/search-state'
import { settingsOpen } from '../../shared/settings-state'
import SettingsMenu from '../settings/SettingsMenu.vue'
import SettingsScreenMenu from '../settings/SettingsScreenMenu.vue'
import MobileSheet from '../MobileSheet.vue'
import BookmarksPanel from '../bookmarks/BookmarksPanel.vue'
import { useMobileNavigation } from '../../composables/use-mobile-navigation'

withDefaults(
  defineProps<{
    placement?: NavActionsPlacement
  }>(),
  { placement: 'navbar' }
)

const { mobile } = useMobileNavigation()
const settingsButton = ref<HTMLButtonElement | null>(null)
function setSettingsButton(element: unknown) {
  settingsButton.value = element instanceof HTMLButtonElement ? element : null
}
const settingsDrawer = computed({
  get: () => settingsOpen.value,
  set: (value: boolean) => {
    settingsOpen.value = value
  }
})
watch(mobile, (value) => {
  if (!value) settingsOpen.value = false
})
</script>

<template>
  <div
    class="nav-actions-container"
    :class="{ 'nav-actions-container--sidebar': placement === 'sidebar' }"
  >
    <div class="nav-actions" role="group" aria-label="Site actions">
      <template v-for="(action, i) in navActions" :key="i">
        <div class="nav-action" :class="`nav-action--${action.type}`">
          <button
            v-if="action.type === 'search'"
            type="button"
            class="nav-action-btn"
            aria-label="Search"
            aria-keyshortcuts="/ control+k meta+k"
            @click="openSearch()"
          >
            <span class="i-hugeicons:search-01 nav-action-icon" aria-hidden="true" />
          </button>

          <WotakuSocialLink
            v-else-if="action.type === 'link'"
            :icon="action.icon"
            :link="action.link"
            :aria-label="action.label"
            :me="false"
          />

          <template v-else-if="action.type === 'settings'">
            <SettingsMenu :placement="placement" />
            <button
              :ref="setSettingsButton"
              type="button"
              class="nav-action-btn nav-settings-mobile"
              aria-label="Settings"
              aria-haspopup="dialog"
              :aria-expanded="settingsDrawer"
              aria-controls="mobile-settings-panel"
              @click="settingsDrawer = !settingsDrawer"
            >
              <span class="i-hugeicons:cog nav-action-icon" aria-hidden="true" />
            </button>
            <MobileSheet
              v-if="mobile"
              v-model:open="settingsDrawer"
              id="mobile-settings-panel"
              title="Settings"
              fit-content
              :return-focus="settingsButton"
            >
              <SettingsScreenMenu />
            </MobileSheet>
          </template>
          <BookmarksPanel
            v-else-if="action.type === 'bookmarks'"
            :placement="placement"
          />
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.nav-actions-container {
  display: flex;
  align-items: center;
}

.nav-actions-container--sidebar {
  --nav-pill-item-size: 40px;
  --nav-pill-icon-size: 20px;
  width: 100%;
  height: auto;
}

.nav-actions-container--sidebar .nav-actions {
  flex-direction: column;
  width: 100%;
  height: auto;
  gap: 2px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.nav-actions-container--sidebar .nav-action {
  width: var(--nav-pill-item-size);
  height: var(--nav-pill-item-size);
  border-radius: 10px;
}

.nav-actions-container--sidebar .nav-action--link {
  display: flex;
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: var(--nav-pill-gap);
  height: var(--nav-pill-height);
  padding: 0 var(--nav-pill-pad);
  border-radius: var(--nav-pill-radius);
  background: var(--nav-pill-bg);
  border: 1px solid var(--nav-pill-border);
  backdrop-filter: blur(var(--nav-pill-blur));
  -webkit-backdrop-filter: blur(var(--nav-pill-blur));
}

.nav-action {
  flex: none;
  width: var(--nav-pill-item-size);
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* collapse the slot when bookmarks are disabled */
.nav-action--bookmarks:empty {
  display: none;
}

/* Social links move to the full-screen menu on phones and tablets. */
.nav-action--link {
  display: none;
}

@media (min-width: 960px) {
  .nav-action--link {
    display: flex;
  }
}

/* Doubled class outranks the later `.nav-action-btn { display: flex }`. */
@media (min-width: 960px) {
  .nav-action-btn.nav-settings-mobile {
    display: none;
  }
}

.nav-action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--wotaku-c-text-1);
  opacity: 0.55;
  transition:
    opacity 0.25s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.nav-action-icon {
  width: var(--nav-pill-icon-size);
  height: var(--nav-pill-icon-size);
  min-width: var(--nav-pill-icon-size);
  min-height: var(--nav-pill-icon-size);
}

.nav-action-btn:hover {
  opacity: 1;
}
.nav-action-btn:active {
  transform: scale(0.94);
}

.nav-actions :deep(.WotakuSocialLink) {
  width: 100% !important;
  height: 100% !important;
  color: var(--wotaku-c-text-1) !important;
  opacity: 0.55;
  transition:
    opacity 0.25s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
}
.nav-actions :deep(.WotakuSocialLink:hover) {
  color: var(--wotaku-c-text-1) !important;
  opacity: 1;
}
.nav-actions :deep(.WotakuSocialLink:active) {
  transform: scale(0.94);
}
.nav-actions :deep(.WotakuSocialLink > span) {
  width: var(--nav-pill-icon-size) !important;
  height: var(--nav-pill-icon-size) !important;
}

.nav-action--settings :deep(.settings-menu-flyout) {
  display: flex !important;
  width: 100% !important;
  height: 100% !important;
  padding: 0 !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

/* Phones and tablets use the sheet gear instead of the flyout. */
@media (max-width: 959px) {
  .nav-action--settings :deep(.settings-menu-flyout) {
    display: none !important;
  }
}

.nav-action--settings :deep(.settings-menu-flyout .button) {
  width: 100% !important;
  height: 100% !important;
  padding: 0 !important;
  display: flex !important;
  justify-content: center !important;
  align-items: center !important;
  color: var(--wotaku-c-text-1);
  opacity: 0.55;
  transition:
    opacity 0.25s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
}
.nav-action--settings :deep(.settings-menu-flyout:hover .button),
.nav-action--settings :deep(.settings-menu-flyout .button[aria-expanded='true']),
.nav-action--settings :deep(.settings-menu-flyout .button:focus-visible) {
  opacity: 1;
}
.nav-action--settings :deep(.settings-menu-flyout .button:active) {
  transform: scale(0.94);
}

.nav-action--settings :deep(.settings-menu-flyout .text) {
  color: var(--wotaku-c-text-1) !important;
}

.nav-action--settings :deep(.option-icon) {
  width: var(--nav-pill-icon-size);
  height: var(--nav-pill-icon-size);
}

.nav-action--settings :deep(.wotaku-icon-chevron-down) {
  display: none;
}

/* Match the compact rail's item hover, focus and open states. */
.nav-actions-container--sidebar .nav-action-btn,
.nav-actions-container--sidebar :deep(.bookmarks-btn),
.nav-actions-container--sidebar :deep(.WotakuSocialLink),
.nav-actions-container--sidebar :deep(.settings-menu-flyout .button) {
  border-radius: 10px;
  color: var(--wotaku-c-text-2) !important;
  opacity: 0.9;
  transition:
    background-color 0.2s,
    color 0.2s,
    opacity 0.25s,
    transform 0.15s !important;
}

.nav-actions-container--sidebar :deep(.settings-menu-flyout .text) {
  color: inherit !important;
}

.nav-actions-container--sidebar .nav-action-btn:hover,
.nav-actions-container--sidebar .nav-action-btn:focus-visible,
.nav-actions-container--sidebar .nav-action-btn[aria-expanded='true'],
.nav-actions-container--sidebar :deep(.bookmarks-btn:hover),
.nav-actions-container--sidebar :deep(.bookmarks-btn:focus-visible),
.nav-actions-container--sidebar :deep(.bookmarks-btn[aria-expanded='true']),
.nav-actions-container--sidebar :deep(.WotakuSocialLink:hover),
.nav-actions-container--sidebar :deep(.WotakuSocialLink:focus-visible),
.nav-actions-container--sidebar :deep(.settings-menu-flyout:hover .button),
.nav-actions-container--sidebar :deep(.settings-menu-flyout .button:hover),
.nav-actions-container--sidebar :deep(.settings-menu-flyout .button:focus-visible),
.nav-actions-container--sidebar
  :deep(.settings-menu-flyout .button[aria-expanded='true']) {
  background-color: var(--wotaku-c-sidebar-active, var(--wotaku-c-bg-soft));
  color: var(--wotaku-c-brand-1) !important;
  opacity: 1;
}

.nav-actions-container--sidebar .nav-action-btn:focus-visible,
.nav-actions-container--sidebar :deep(.bookmarks-btn:focus-visible),
.nav-actions-container--sidebar :deep(.WotakuSocialLink:focus-visible),
.nav-actions-container--sidebar :deep(.settings-menu-flyout .button:focus-visible) {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
}
</style>
