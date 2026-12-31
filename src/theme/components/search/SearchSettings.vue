<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { onClickOutside, useElementBounding } from '@vueuse/core'
import { computed, nextTick, ref, watch } from 'vue'
import MobileSheet from '../MobileSheet.vue'
import SearchSettingsSections from './SearchSettingsSections.vue'

const props = withDefaults(
  defineProps<{
    showSettingsPopup: boolean
    settingsButtonRef: HTMLElement | undefined
    /** Search dialog root for the teleported desktop popup. */
    portalTarget?: HTMLElement
    mobile?: boolean
  }>(),
  {
    mobile: false
  }
)

const emit = defineEmits<{
  'update:showSettingsPopup': [value: boolean]
}>()

const settingsPopupRef = ref<HTMLDivElement>()
const settingsBounding = useElementBounding(() => props.settingsButtonRef)
const settingsPopupBounding = useElementBounding(settingsPopupRef)
const showFade = ref(true)

const SETTINGS_POPUP_GAP = 8
const SETTINGS_VIEWPORT_MARGIN = 12

/* Untransformed width; the popup is scaled during its enter transition. */
const settingsPopupWidth = ref(0)

function measureSettingsPopup() {
  settingsPopupWidth.value = settingsPopupRef.value?.offsetWidth ?? 0
}

const settingsFadeStyle = computed(() => ({
  top: `${settingsPopupBounding.bottom.value - 56}px`,
  left: `${settingsPopupBounding.left.value}px`,
  width: `${settingsPopupBounding.width.value}px`
}))

const settingsFadeReady = computed(() => settingsPopupBounding.width.value > 0)

function onSettingsScroll() {
  const el = settingsPopupRef.value

  if (!el) return

  const { scrollTop, scrollHeight, clientHeight } = el
  showFade.value = scrollTop + clientHeight < scrollHeight - 4
}

type HelpSection =
  | 'mode'
  | 'view'
  | 'ribbon'
  | 'preload'
  | 'highlight'
  | 'history'
  | 'path'
const activeHelpSection = ref<HelpSection | null>(null)
const helpPopupEl = ref<HTMLDivElement>()
const helpPopupPos = ref({ top: -9999, left: -9999 })

watch(
  () => props.showSettingsPopup,
  async (val) => {
    if (!val) {
      activeHelpSection.value = null
      helpPopupPos.value = { top: -9999, left: -9999 }
      return
    }

    if (props.mobile) return

    await nextTick()
    settingsBounding.update()
    measureSettingsPopup()
    onSettingsScroll()
  }
)

const canHoverHelp = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches

function positionHelpPopup(btn: HTMLElement) {
  helpPopupPos.value = { top: -9999, left: -9999 }
  const rect = btn.getBoundingClientRect()
  const menuRect = settingsPopupRef.value?.getBoundingClientRect()
  nextTick(() => {
    const popupW = helpPopupEl.value?.offsetWidth || 260
    const popupH = helpPopupEl.value?.offsetHeight || 200
    const vw = window.innerWidth
    const margin = 8
    const isMobile = vw < 960

    if (isMobile) {
      const vh = window.innerHeight
      const aboveTop = rect.top - popupH - margin
      const belowTop = rect.bottom + margin
      const belowFits = belowTop + popupH <= vh - margin
      const top =
        aboveTop >= margin
          ? aboveTop
          : belowFits
            ? belowTop
            : Math.max(margin, vh - popupH - margin)
      const left = Math.max(margin, Math.min((vw - popupW) / 2, vw - popupW - margin))
      helpPopupPos.value = { top, left }
    } else {
      const anchorLeft = menuRect ? menuRect.left : rect.left
      helpPopupPos.value = {
        left: Math.max(margin, anchorLeft - popupW - 16),
        top: rect.top
      }
    }
  })
}

function closeHelpSection() {
  activeHelpSection.value = null
  helpPopupPos.value = { top: -9999, left: -9999 }
}

function toggleHelpSection(section: HelpSection, e: MouseEvent) {
  if (canHoverHelp()) {
    activeHelpSection.value = section
    positionHelpPopup(e.currentTarget as HTMLElement)
    return
  }

  if (activeHelpSection.value === section) {
    closeHelpSection()
    return
  }

  activeHelpSection.value = section
  positionHelpPopup(e.currentTarget as HTMLElement)
}

function onHelpEnter(section: HelpSection, e: MouseEvent) {
  if (!canHoverHelp()) return

  activeHelpSection.value = section
  positionHelpPopup(e.currentTarget as HTMLElement)
}

function onHelpLeave() {
  if (!canHoverHelp()) return

  closeHelpSection()
}

const settingsPopupStyle = computed(() => {
  if (props.mobile) return undefined

  // Viewport coords: anchor under the settings button, clamped on screen.
  const anchorLeft = settingsBounding.left.value
  const popupWidth = settingsPopupWidth.value
  const viewportWidth =
    typeof window === 'undefined'
      ? anchorLeft + popupWidth + SETTINGS_VIEWPORT_MARGIN
      : window.innerWidth
  const maxLeft = Math.max(
    SETTINGS_VIEWPORT_MARGIN,
    viewportWidth - popupWidth - SETTINGS_VIEWPORT_MARGIN
  )
  const left = popupWidth
    ? Math.min(Math.max(anchorLeft, SETTINGS_VIEWPORT_MARGIN), maxLeft)
    : anchorLeft

  return {
    top: `${settingsBounding.bottom.value + SETTINGS_POPUP_GAP}px`,
    left: `${left}px`
  }
})

const settingsBtnEl = computed(() => props.settingsButtonRef)

function isSettingsTrigger(target: EventTarget | null) {
  if (!(target instanceof Element)) return false

  return Boolean(target.closest('.search-header-btn, .settings-toggle-btn'))
}

onClickOutside(
  settingsPopupRef,
  (event) => {
    if (props.mobile) return

    // The trigger toggles the popup itself; never let the outside handler race it.
    if (isSettingsTrigger(event.target)) return

    emit('update:showSettingsPopup', false)
  },
  { ignore: [settingsBtnEl] }
)
</script>

<template>
  <MobileSheet
    v-if="mobile"
    :open="showSettingsPopup"
    id="search-settings-popup"
    title="Search settings"
    fit-content
    :return-focus="settingsButtonRef ?? null"
    @update:open="emit('update:showSettingsPopup', $event)"
  >
    <div class="search-settings-sheet" @click="closeHelpSection">
      <SearchSettingsSections
        :active-help-section="activeHelpSection"
        @toggle-help="toggleHelpSection"
        @help-enter="onHelpEnter"
        @help-leave="onHelpLeave"
      />
    </div>
  </MobileSheet>

  <!-- Escape the animated shell so fixed positioning is viewport-based. -->
  <Teleport v-else :to="portalTarget ?? 'body'" :disabled="!portalTarget">
    <Transition name="settings-popup">
      <div
        v-if="showSettingsPopup"
        ref="settingsPopupRef"
        id="search-settings-popup"
        class="search-settings-popup"
        :inert="!showSettingsPopup"
        :style="settingsPopupStyle"
        @scroll.passive="onSettingsScroll"
        @click="closeHelpSection"
      >
        <SearchSettingsSections
          :active-help-section="activeHelpSection"
          @toggle-help="toggleHelpSection"
          @help-enter="onHelpEnter"
          @help-leave="onHelpLeave"
        />
      </div>
    </Transition>

    <Transition name="settings-fade">
      <div
        v-if="showSettingsPopup && showFade && settingsFadeReady"
        class="search-settings-fade-overlay"
        :style="settingsFadeStyle"
      />
    </Transition>
  </Teleport>

  <!-- Help popups -->
  <Teleport to="body">
    <Transition name="help-popup-fade">
      <div
        v-if="activeHelpSection && showSettingsPopup"
        ref="helpPopupEl"
        class="search-help-popup"
        :style="{ top: helpPopupPos.top + 'px', left: helpPopupPos.left + 'px' }"
      >
        <template v-if="activeHelpSection === 'mode'">
          <h4 class="sh-title">
            <span class="i-hugeicons:search-01 sh-title-icon" aria-hidden="true" />
            Search Mode
          </h4>
          <p class="sh-desc">Choose how queries are matched against content.</p>
          <div class="sh-options">
            <div class="sh-option">
              <strong
                ><span class="i-hugeicons:regex sh-option-icon" aria-hidden="true" />
                Exact</strong
              >
              <span>Matches the exact phrase you type</span>
            </div>
            <div class="sh-option">
              <strong
                ><span class="i-hugeicons:locate-off sh-option-icon" aria-hidden="true" />
                Fuzzy</strong
              >
              <span>Approximate matching that tolerates typos</span>
            </div>
            <div class="sh-option">
              <strong
                ><span class="i-hugeicons:globe-02 sh-option-icon" aria-hidden="true" />
                URL</strong
              >
              <span>Searches through hyperlinks</span>
            </div>
          </div>
        </template>
        <template v-else-if="activeHelpSection === 'view'">
          <h4 class="sh-title">
            <span class="i-hugeicons:layout-list sh-title-icon" aria-hidden="true" />
            Result View
          </h4>
          <p class="sh-desc">Controls how search results are displayed.</p>
          <div class="sh-options">
            <div class="sh-option">
              <strong
                ><span
                  class="i-hugeicons:text-align-left sh-option-icon"
                  aria-hidden="true"
                />
                Detail</strong
              >
              <span>Shows a content excerpt below each result. Uses more memory.</span>
            </div>
            <div class="sh-option">
              <strong
                ><span class="i-hugeicons:list sh-option-icon" aria-hidden="true" />
                List</strong
              >
              <span>Compact list of titles only. Uses less memory.</span>
            </div>
          </div>
        </template>
        <template v-else-if="activeHelpSection === 'preload'">
          <h4 class="sh-title">
            <span class="i-hugeicons:layers-01 sh-title-icon" aria-hidden="true" />
            Excerpt Preload
          </h4>
          <p class="sh-desc">
            Renders excerpts for upcoming result pages ahead of time in Detail view.
          </p>
          <div class="sh-options">
            <div class="sh-option">
              <strong>All</strong>
              <span>Prepares every result page. Uses more memory.</span>
            </div>
            <div class="sh-option">
              <strong>Next</strong>
              <span>Also prepares the next page so flipping forward is instant</span>
            </div>
            <div class="sh-option">
              <strong>Off</strong>
              <span>Only the visible page. Uses the least memory.</span>
            </div>
          </div>
        </template>
        <template v-else-if="activeHelpSection === 'highlight'">
          <h4 class="sh-title">
            <span class="i-hugeicons:highlighter sh-title-icon" aria-hidden="true" />
            Search Result Highlight
          </h4>
          <p class="sh-desc">Highlights the exact result you open.</p>
          <div class="sh-options">
            <div class="sh-option">
              <strong>Soft</strong>
              <span>Soft accent background with a solid border.</span>
            </div>
            <div class="sh-option">
              <strong>Solid</strong>
              <span>Solid accent fill with no border.</span>
            </div>
          </div>
        </template>
        <template v-else-if="activeHelpSection === 'ribbon'">
          <h4 class="sh-title">
            <span class="i-hugeicons:menu-01 sh-title-icon" aria-hidden="true" />
            Page Ribbon
          </h4>
          <p class="sh-desc">How result pages are displayed in the search bar.</p>
          <div class="sh-options">
            <div class="sh-option">
              <strong>Tabs</strong>
              <span>Horizontal page list.</span>
            </div>
            <div class="sh-option">
              <strong>List</strong>
              <span>Vertical page list.</span>
            </div>
          </div>
        </template>
        <template v-else-if="activeHelpSection === 'history'">
          <h4 class="sh-title">
            <span class="i-hugeicons:clock-01 sh-title-icon" aria-hidden="true" />
            Search History
          </h4>
          <p class="sh-desc">
            Saves recent searches and shows them when the search bar is empty.
          </p>
        </template>
        <template v-else-if="activeHelpSection === 'path'">
          <h4 class="sh-title">
            <span class="i-hugeicons:route-01 sh-title-icon" aria-hidden="true" />
            Result Path
          </h4>
          <p class="sh-desc">Controls how much of each result's location is shown.</p>
          <div class="sh-options">
            <div class="sh-option">
              <strong>On</strong>
              <span>Short path with headings and the result title.</span>
            </div>
            <div class="sh-option">
              <strong>Off</strong>
              <span>Full path including folders and the page title.</span>
            </div>
          </div>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
.search-settings-popup {
  position: fixed;
  z-index: 200;
  transform-origin: top left;
  background: var(--wotaku-c-bg-elv);
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 12px;
  padding: 12px;
  box-shadow: var(--wotaku-shadow-3);
  display: flex;
  flex-direction: column;
  width: 228px;
  max-width: calc(100vw - 24px);
  max-height: min(320px, 60vh);
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.search-settings-popup::-webkit-scrollbar {
  display: none;
}

.settings-section {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.settings-section + .settings-section {
  border-top: 1px solid var(--wotaku-c-divider);
  margin-top: 8px;
  padding-top: 8px;
}

.settings-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.settings-section-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 500;
  color: var(--wotaku-c-text-1);
}

.settings-help-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  min-height: 24px;
  padding: 3px;
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--wotaku-c-text-2);
  transition: color 0.15s;
  border-radius: 3px;
  line-height: 1;
}

.settings-help-btn:hover,
.settings-help-btn.active {
  color: var(--wotaku-c-text-1);
}

.settings-help-icon {
  display: block;
  width: 16px;
  height: 16px;
  min-width: 16px;
  min-height: 16px;
}

.settings-section-icon {
  flex: none;
  width: 14px;
  height: 14px;
  min-width: 14px;
  min-height: 14px;
}

.settings-options {
  border-radius: 12px;
  outline: 2px dashed transparent;
  outline-offset: 4px;
  transition: outline-color 0.2s ease;
}

.settings-options.is-highlighted {
  outline-color: var(--wotaku-c-brand-1);
}

.settings-popup-enter-active,
.settings-popup-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.settings-popup-enter-from,
.settings-popup-leave-to {
  opacity: 0;
  transform: scale(0.92) translateY(-4px);
}

.search-settings-fade-overlay {
  position: fixed;
  z-index: 200;
  height: 56px;
  pointer-events: none;
  background: linear-gradient(to bottom, transparent, var(--wotaku-c-bg-elv));
  border-radius: 0 0 12px 12px;
}

.settings-fade-enter-active {
  transition: opacity 0.2s;
}

.settings-fade-leave-active {
  transition: none;
}

.settings-fade-enter-from,
.settings-fade-leave-to {
  opacity: 0;
}

.search-help-popup {
  position: fixed;
  z-index: 10000;
  width: 280px;
  background: var(--wotaku-c-bg-elv);
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  pointer-events: none;
}

.help-popup-fade-enter-active,
.help-popup-fade-leave-active {
  transition: opacity 0.15s ease;
}

.help-popup-fade-enter-from,
.help-popup-fade-leave-to {
  opacity: 0;
}

.sh-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 1rem;
  font-weight: 600;
  color: var(--wotaku-c-text-1);
  margin: 0 0 4px;
}

.sh-title-icon {
  flex-shrink: 0;
  opacity: 0.8;
  width: 16px;
  height: 16px;
  min-width: 16px;
  min-height: 16px;
}

.sh-option-icon {
  flex: none;
  width: 14px;
  height: 14px;
  min-width: 14px;
  min-height: 14px;
}

.sh-option span.sh-option-icon {
  font-size: inherit;
  color: inherit;
}

.sh-desc {
  font-size: 0.875rem;
  color: var(--wotaku-c-text-2);
  margin: 0 0 6px;
  line-height: 1.5;
}

.sh-options {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.sh-option {
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: var(--wk-c-menu-bg);
  border-radius: 12px;
  padding: 10px 12px;
}

.dark .sh-option {
  background: var(--wk-c-menu-bg);
}

.sh-option strong {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--wotaku-c-text-1);
}

.sh-option span {
  font-size: 0.875rem;
  color: var(--wotaku-c-text-2);
  line-height: 1.4;
}

@media (max-width: 959px) {
  .search-help-popup {
    position: fixed !important;
    width: calc(100vw - 16px);
    max-width: 300px;
  }
}
</style>
