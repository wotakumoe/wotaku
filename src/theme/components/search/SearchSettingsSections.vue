<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { SegmentedControl } from '@/theme/components/ui'
import {
  excerptPreload,
  ribbonStyle,
  saveHistoryEnabled,
  searchMode,
  searchResultHighlightMode,
  shortSearchPath,
  showDetailedList
} from '../../shared/search-state'

type HelpSection =
  | 'mode'
  | 'view'
  | 'ribbon'
  | 'preload'
  | 'highlight'
  | 'history'
  | 'path'

defineProps<{
  activeHelpSection: HelpSection | null
}>()

const emit = defineEmits<{
  'toggle-help': [section: HelpSection, event: MouseEvent]
  'help-enter': [section: HelpSection, event: MouseEvent]
  'help-leave': []
}>()

const searchModeOptions = [
  { value: 'exact', label: 'Exact' },
  { value: 'fuzzy', label: 'Fuzzy' },
  { value: 'url', label: 'Url' }
]
const viewOptions = [
  { value: true, label: 'Detail' },
  { value: false, label: 'List' }
]
const ribbonOptions = [
  { value: 'tabs', label: 'Tabs' },
  { value: 'list', label: 'List' }
]
const preloadOptions = [
  { value: 'all', label: 'All' },
  { value: 'next', label: 'Next' },
  { value: 'off', label: 'Off' }
]
const highlightOptions = [
  { value: 'soft', label: 'Soft' },
  { value: 'solid', label: 'Solid' },
  { value: 'off', label: 'Off' }
]
const historyOptions = [
  { value: true, label: 'On' },
  { value: false, label: 'Off' }
]
const pathOptions = [
  { value: true, label: 'On' },
  { value: false, label: 'Off' }
]
</script>

<template>
  <!-- Mode -->
  <div class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <span class="i-hugeicons:search-01 settings-section-icon" aria-hidden="true" />
        Mode
      </div>
      <button
        type="button"
        class="settings-help-btn"
        :class="{ active: activeHelpSection === 'mode' }"
        aria-label="Search mode help"
        @click.stop="emit('toggle-help', 'mode', $event)"
        @mouseenter="emit('help-enter', 'mode', $event)"
        @mouseleave="emit('help-leave')"
      >
        <span class="i-hugeicons:help-circle settings-help-icon" aria-hidden="true" />
      </button>
    </div>
    <div
      class="settings-options"
      :class="{ 'is-highlighted': activeHelpSection === 'mode' }"
    >
      <SegmentedControl
        v-model="searchMode"
        :items="searchModeOptions"
        aria-label="Search mode"
      />
    </div>
  </div>

  <!-- Highlight -->
  <div class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <span class="i-hugeicons:highlighter settings-section-icon" aria-hidden="true" />
        Highlight
      </div>
      <button
        type="button"
        class="settings-help-btn"
        :class="{ active: activeHelpSection === 'highlight' }"
        aria-label="Search result highlight help"
        @click.stop="emit('toggle-help', 'highlight', $event)"
        @mouseenter="emit('help-enter', 'highlight', $event)"
        @mouseleave="emit('help-leave')"
      >
        <span class="i-hugeicons:help-circle settings-help-icon" aria-hidden="true" />
      </button>
    </div>
    <div
      class="settings-options"
      :class="{ 'is-highlighted': activeHelpSection === 'highlight' }"
    >
      <SegmentedControl
        v-model="searchResultHighlightMode"
        :items="highlightOptions"
        aria-label="Result highlight"
      />
    </div>
  </div>

  <!-- History -->
  <div class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <span class="i-hugeicons:clock-01 settings-section-icon" aria-hidden="true" />
        History
      </div>
      <button
        type="button"
        class="settings-help-btn"
        :class="{ active: activeHelpSection === 'history' }"
        aria-label="Search history help"
        @click.stop="emit('toggle-help', 'history', $event)"
        @mouseenter="emit('help-enter', 'history', $event)"
        @mouseleave="emit('help-leave')"
      >
        <span class="i-hugeicons:help-circle settings-help-icon" aria-hidden="true" />
      </button>
    </div>
    <div
      class="settings-options"
      :class="{ 'is-highlighted': activeHelpSection === 'history' }"
    >
      <SegmentedControl
        v-model="saveHistoryEnabled"
        :items="historyOptions"
        aria-label="Search history"
      />
    </div>
  </div>

  <!-- Path -->
  <div class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <span class="i-hugeicons:route-01 settings-section-icon" aria-hidden="true" />
        Short path
      </div>
      <button
        type="button"
        class="settings-help-btn"
        :class="{ active: activeHelpSection === 'path' }"
        aria-label="Search path help"
        @click.stop="emit('toggle-help', 'path', $event)"
        @mouseenter="emit('help-enter', 'path', $event)"
        @mouseleave="emit('help-leave')"
      >
        <span class="i-hugeicons:help-circle settings-help-icon" aria-hidden="true" />
      </button>
    </div>
    <div
      class="settings-options"
      :class="{ 'is-highlighted': activeHelpSection === 'path' }"
    >
      <SegmentedControl
        v-model="shortSearchPath"
        :items="pathOptions"
        aria-label="Short path"
      />
    </div>
  </div>

  <!-- Preload -->
  <div v-if="searchMode !== 'url' && showDetailedList" class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <span class="i-hugeicons:layers-01 settings-section-icon" aria-hidden="true" />
        Preload
      </div>
      <button
        type="button"
        class="settings-help-btn"
        :class="{ active: activeHelpSection === 'preload' }"
        aria-label="Excerpt preload help"
        @click.stop="emit('toggle-help', 'preload', $event)"
        @mouseenter="emit('help-enter', 'preload', $event)"
        @mouseleave="emit('help-leave')"
      >
        <span class="i-hugeicons:help-circle settings-help-icon" aria-hidden="true" />
      </button>
    </div>
    <div
      class="settings-options"
      :class="{ 'is-highlighted': activeHelpSection === 'preload' }"
    >
      <SegmentedControl
        v-model="excerptPreload"
        :items="preloadOptions"
        aria-label="Excerpt preload"
      />
    </div>
  </div>

  <!-- Ribbon -->
  <div class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <span class="i-hugeicons:menu-01 settings-section-icon" aria-hidden="true" />
        Ribbon
      </div>
      <button
        type="button"
        class="settings-help-btn"
        :class="{ active: activeHelpSection === 'ribbon' }"
        aria-label="Ribbon style help"
        @click.stop="emit('toggle-help', 'ribbon', $event)"
        @mouseenter="emit('help-enter', 'ribbon', $event)"
        @mouseleave="emit('help-leave')"
      >
        <span class="i-hugeicons:help-circle settings-help-icon" aria-hidden="true" />
      </button>
    </div>
    <div
      class="settings-options"
      :class="{ 'is-highlighted': activeHelpSection === 'ribbon' }"
    >
      <SegmentedControl
        v-model="ribbonStyle"
        :items="ribbonOptions"
        aria-label="Ribbon style"
      />
    </div>
  </div>

  <!-- View -->
  <div v-if="searchMode !== 'url'" class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <span class="i-hugeicons:layout-list settings-section-icon" aria-hidden="true" />
        View
      </div>
      <button
        type="button"
        class="settings-help-btn"
        :class="{ active: activeHelpSection === 'view' }"
        aria-label="Result view help"
        @click.stop="emit('toggle-help', 'view', $event)"
        @mouseenter="emit('help-enter', 'view', $event)"
        @mouseleave="emit('help-leave')"
      >
        <span class="i-hugeicons:help-circle settings-help-icon" aria-hidden="true" />
      </button>
    </div>
    <div
      class="settings-options"
      :class="{ 'is-highlighted': activeHelpSection === 'view' }"
    >
      <SegmentedControl
        v-model="showDetailedList"
        :items="viewOptions"
        aria-label="Result view"
      />
    </div>
  </div>
</template>
