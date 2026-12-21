<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { ref } from 'vue'

defineProps<{
  filterText: string
  searchLoading: boolean
  showSettingsPopup: boolean
  hideSettings?: boolean
  buttonText: string
  disableReset: boolean
  searchMotionForm: string | object
  formMotion: Record<string, unknown>
  translate: (key: string) => string
}>()

const emit = defineEmits<{
  'update:filterText': [value: string]
  resetSearch: []
  searchBarClick: [event: PointerEvent]
  toggleSettings: []
}>()

const searchInput = ref<HTMLInputElement>()
const settingsButtonRef = ref<HTMLButtonElement>()

defineExpose({ searchInput, settingsButtonRef })
</script>

<template>
  <component
    :is="searchMotionForm"
    class="search-bar"
    v-bind="formMotion"
    @pointerup="emit('searchBarClick', $event)"
    @submit.prevent=""
  >
    <label :title="buttonText" id="localsearch-label" for="localsearch-input">
      <span aria-hidden="true" class="i-hugeicons-search-01 search-icon" />
      <span class="visually-hidden">{{ buttonText }}</span>
    </label>
    <input
      ref="searchInput"
      :value="filterText"
      @input="emit('update:filterText', ($event.target as HTMLInputElement).value)"
      aria-autocomplete="both"
      aria-labelledby="localsearch-label"
      autocapitalize="off"
      autocomplete="off"
      autocorrect="off"
      class="search-input"
      id="localsearch-input"
      enterkeyhint="go"
      maxlength="64"
      :placeholder="buttonText"
      spellcheck="false"
      type="search"
    />
    <div class="search-actions">
      <span role="status">
        <span class="visually-hidden">{{ searchLoading ? 'Searching…' : '' }}</span>
        <img v-if="searchLoading" class="search-loading-bubba" src="/bubba.webp" alt="" />
      </span>

      <button
        v-if="!hideSettings"
        ref="settingsButtonRef"
        type="button"
        class="mode-btn settings-toggle-btn"
        :class="{ 'mode-active': showSettingsPopup }"
        title="Search settings"
        aria-label="Search settings"
        :aria-expanded="showSettingsPopup"
        aria-controls="search-settings-popup"
        @pointerdown.stop
        @click.stop="emit('toggleSettings')"
      >
        <span
          class="i-hugeicons:cog"
          aria-hidden="true"
          :style="{
            width: '18px',
            height: '18px',
            minWidth: '18px',
            minHeight: '18px'
          }"
        />
      </button>
      <button
        class="clear-button"
        type="reset"
        :disabled="disableReset"
        :title="translate('modal.resetButtonTitle')"
        :aria-label="translate('modal.resetButtonTitle')"
        @click="emit('resetSearch')"
      >
        <span
          class="i-hugeicons:x"
          aria-hidden="true"
          :style="{
            width: '18px',
            height: '18px',
            minWidth: '18px',
            minHeight: '18px'
          }"
        />
      </button>
    </div>
  </component>
</template>

<style>
.search-bar {
  flex: 0 0 auto !important;
  min-height: 44px !important;
  border: 2px solid #3d3d3d;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  cursor: text;
  transition: border-color 0.15s;
}

@media (max-width: 767px) {
  .search-bar {
    min-height: 44px !important;
  }
}

.search-bar:focus-within {
  border-color: var(--wotaku-c-brand-1);
}

label[for='localsearch-input'] {
  display: inline-flex;
  align-items: center;
  flex: none;
}

.search-bar .search-icon {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 0;
  color: var(--wotaku-c-text-2);
}

.search-input {
  flex: 1 1 auto;
  min-width: 0;
  padding: 6px 0;
  font-size: inherit;
  width: 100%;
}

.search-input::-webkit-search-cancel-button {
  display: none;
}

.search-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 4px;
}

.search-loading-bubba {
  display: block;
  margin-inline-end: 6px;
  width: 32px;
  height: 28px;
  object-fit: contain;
  image-rendering: pixelated;
  user-select: none;
}

@media (any-pointer: coarse) {
  .search-actions {
    gap: 8px;
  }
}

.search-actions button {
  padding: 8px;
}

.search-actions button:not([disabled]):hover {
  color: var(--wotaku-c-brand-1);
}

.search-actions button.clear-button:disabled {
  opacity: 0.37;
}

.mode-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 5px 7px;
  color: var(--wotaku-c-text-2);
  background: transparent;
  border: none;
  cursor: pointer;
  transition:
    color 0.15s,
    background-color 0.15s;
  border-radius: 0;
}

.mode-btn:hover {
  color: var(--wotaku-c-text-1);
  background: var(--wotaku-c-default-soft);
}

.mode-btn.mode-active {
  color: var(--wotaku-c-brand-1);
  background: color-mix(in srgb, var(--wotaku-c-brand-1) 10%, transparent);
}

.search-actions .settings-toggle-btn,
.search-actions .clear-button {
  display: flex;
  border: none;
  border-radius: 0;
  background: transparent;
  color: var(--wotaku-c-text-1);
  opacity: 0.55;
  padding: 8px 4px;
  transition:
    opacity 0.25s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.search-actions button.settings-toggle-btn:not([disabled]):hover,
.search-actions button.clear-button:not([disabled]):hover,
.settings-toggle-btn.mode-active {
  color: var(--wotaku-c-text-1);
  opacity: 1;
  background: transparent;
}

.settings-toggle-btn:active,
.clear-button:not([disabled]):active {
  transform: scale(0.94);
}

html.effects-disabled .settings-toggle-btn,
html.effects-disabled .clear-button {
  transition: none;
}

html.effects-disabled .settings-toggle-btn:active,
html.effects-disabled .clear-button:active {
  transform: none;
}
</style>
