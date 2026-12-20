<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import {
  CircleHelp,
  Clock,
  Highlighter,
  Layers,
  LayoutList,
  Menu,
  Search
} from 'lucide-vue-next'
import { SegmentedControl } from '@/theme/components/ui'
import {
  excerptPreload,
  ribbonStyle,
  saveHistoryEnabled,
  searchMode,
  searchResultHighlightMode,
  showDetailedList
} from '../../shared/search-state'

type HelpSection = 'mode' | 'view' | 'ribbon' | 'preload' | 'highlight' | 'history'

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
</script>

<template>
  <!-- Mode -->
  <div class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <Search :size="14" stroke-width="1.75" />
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
        <CircleHelp class="settings-help-icon" aria-hidden="true" />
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
        <Highlighter :size="14" stroke-width="1.75" />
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
        <CircleHelp class="settings-help-icon" aria-hidden="true" />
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
        <Clock :size="14" stroke-width="1.75" />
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
        <CircleHelp class="settings-help-icon" aria-hidden="true" />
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

  <!-- Preload -->
  <div v-if="searchMode !== 'url' && showDetailedList" class="settings-section">
    <div class="settings-section-header">
      <div class="settings-section-label">
        <Layers :size="14" stroke-width="1.75" />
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
        <CircleHelp class="settings-help-icon" aria-hidden="true" />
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
        <Menu :size="14" stroke-width="1.75" />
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
        <CircleHelp class="settings-help-icon" aria-hidden="true" />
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
        <LayoutList :size="14" stroke-width="1.75" />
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
        <CircleHelp class="settings-help-icon" aria-hidden="true" />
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
