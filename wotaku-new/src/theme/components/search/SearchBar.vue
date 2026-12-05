<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { Settings, X } from 'lucide-vue-next'
import { ref } from 'vue'

defineProps<{
  filterText: string
  searchLoading: boolean
  showSettingsPopup: boolean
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
  close: []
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
      <span aria-hidden="true" class="wotaku-icon-search search-icon local-search-icon" />
      <span class="visually-hidden">{{ buttonText }}</span>
    </label>
    <div class="search-actions before">
      <button
        class="back-button"
        type="button"
        :title="translate('modal.backButtonTitle')"
        :aria-label="translate('modal.backButtonTitle')"
        @click="emit('close')"
      >
        <span aria-hidden="true" class="wotaku-icon-arrow-left local-search-icon" />
      </button>
    </div>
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
        ref="settingsButtonRef"
        type="button"
        class="mode-btn settings-toggle-btn"
        :class="{ 'mode-active': showSettingsPopup }"
        title="Search settings"
        aria-label="Search settings"
        :aria-expanded="showSettingsPopup"
        aria-controls="search-settings-popup"
        @click.stop="emit('toggleSettings')"
      >
        <Settings aria-hidden="true" :size="18" stroke-width="2" />
      </button>
      <button
        class="clear-button"
        type="reset"
        :disabled="disableReset"
        :title="translate('modal.resetButtonTitle')"
        :aria-label="translate('modal.resetButtonTitle')"
        @click="emit('resetSearch')"
      >
        <X aria-hidden="true" :size="18" stroke-width="2" />
      </button>
    </div>
  </component>
</template>

<style>
.search-bar {
  flex: 0 0 auto !important;
  min-height: 44px !important;
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 4px;
  display: flex;
  align-items: center;
  padding: 0 12px;
  cursor: text;
}

@media (max-width: 767px) {
  .search-bar {
    padding: 0 8px;
    min-height: 40px !important;
  }
}

.search-bar:focus-within {
  border-color: var(--wotaku-c-brand-1);
}

.local-search-icon {
  display: block;
  font-size: 18px;
}

.search-icon {
  margin: 8px;
}

@media (max-width: 767px) {
  .search-icon {
    display: none;
  }
}

.search-input {
  flex: 1 1 auto;
  min-width: 0;
  padding: 6px 12px;
  font-size: inherit;
  width: 100%;
}

.search-input::-webkit-search-cancel-button {
  display: none;
}

@media (max-width: 767px) {
  .search-input {
    padding: 6px 4px;
  }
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

@media (min-width: 769px) {
  .search-actions.before {
    display: none;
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

@media (max-width: 767px) {
  .search-actions.before {
    display: flex;
  }

  label[for='localsearch-input'] {
    display: none;
  }
}

.back-button {
  display: none;
  align-items: center;
  justify-content: center;
  padding: 8px;
  border: none;
  background: transparent;
  color: var(--wotaku-c-text-1);
  cursor: pointer;
  transition: color 0.15s;
}

.back-button:hover {
  color: var(--wotaku-c-brand-1);
}

@media (max-width: 767px) {
  .back-button {
    display: flex;
  }
}
</style>
