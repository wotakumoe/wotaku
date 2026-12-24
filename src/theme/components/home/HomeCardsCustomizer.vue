<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import { SegmentedControl } from '@/theme/components/ui'
import { computed, nextTick, ref, watch } from 'vue'
import { renderCardIcon } from '../../shared/link-card/icon-markup'
import customizerStyles from './home-cards-customizer.css?raw'
import HomeCardsPanel from './HomeCardsPanel.vue'
import { useHomeCardsContext } from './home-cards-context'

const CUSTOMIZER_STYLE_ID = 'wotaku-home-cards-customizer-style'

if (typeof document !== 'undefined') {
  let style = document.getElementById(CUSTOMIZER_STYLE_ID) as HTMLStyleElement | null

  if (!style) {
    style = document.createElement('style')
    style.id = CUSTOMIZER_STYLE_ID
    document.head.appendChild(style)
  }

  if (style.textContent !== customizerStyles) style.textContent = customizerStyles
}

const props = withDefaults(
  defineProps<{
    open: boolean
    returnFocus?: HTMLElement | null
  }>(),
  {
    returnFocus: null
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const {
  cards,
  state,
  columnMode,
  viewMode,
  homepageSet,
  panelGrid,
  toggleCard,
  showAll,
  hideAll,
  resetDefaults
} = useHomeCardsContext()

const panelOpen = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value)
})

const cardMap = computed(() => new Map(cards.map((card) => [card.id, card])))

const mediaMobile = useMediaQuery('(max-width: 767px)')
const isMobile = computed(() => mediaMobile.value)
const dropdownOpen = ref(false)
const cardQuery = ref('')

// Close when switching between sheet and modal.
watch(isMobile, () => {
  panelOpen.value = false
})

function matchesCard(card: (typeof cards)[number]) {
  return `${card.title} ${card.details} ${card.section ?? ''}`
    .toLowerCase()
    .includes(cardQuery.value.trim().toLowerCase())
}

const matchingCount = computed(() => cards.filter(matchesCard).length)

type HelpSection = 'view' | 'columns'
const activeHelpSection = ref<HelpSection | null>(null)
const helpPopupEl = ref<HTMLDivElement | null>(null)
const settingsDropdownEl = ref<HTMLDivElement | null>(null)
const helpPopupPos = ref({ top: -9999, left: -9999 })

watch(dropdownOpen, (val) => {
  if (!val) {
    activeHelpSection.value = null
    helpPopupPos.value = { top: -9999, left: -9999 }
  }
})

const canHoverHelp = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches

function positionHelpPopup(btn: HTMLElement) {
  helpPopupPos.value = { top: -9999, left: -9999 }
  const rect = btn.getBoundingClientRect()
  // Anchor to the settings dropdown.
  const menuRect = settingsDropdownEl.value?.getBoundingClientRect()
  nextTick(() => {
    const popupW = helpPopupEl.value?.offsetWidth || 260
    const popupH = helpPopupEl.value?.offsetHeight || 200
    const vw = window.innerWidth
    const margin = 8
    const isMobile = vw < 768

    if (isMobile) {
      const aboveTop = rect.top - popupH - margin
      const belowTop = rect.bottom + margin
      const top = aboveTop >= margin ? aboveTop : belowTop
      const left = Math.max(margin, Math.min((vw - popupW) / 2, vw - popupW - margin))
      helpPopupPos.value = { top, left }
    } else {
      const anchorLeft = menuRect ? menuRect.left : rect.left
      helpPopupPos.value = {
        left: Math.max(margin, anchorLeft - popupW - 16),
        top: Math.max(margin, Math.min(rect.top, window.innerHeight - popupH - margin))
      }
    }
  })
}

function closeHelpSection() {
  activeHelpSection.value = null
  helpPopupPos.value = { top: -9999, left: -9999 }
}

function toggleHelpSection(section: HelpSection, e: MouseEvent) {
  // Hover opens; touch toggles.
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

watch(panelOpen, (open) => {
  if (!open) {
    dropdownOpen.value = false
    cardQuery.value = ''
  }
})

const viewModeOptions = [
  { value: 'default', label: 'Default' },
  { value: 'mini', label: 'Mini' }
]
const columnModeOptions = [
  { value: 'default', label: 'Default' },
  { value: 'max', label: 'Max' }
]

const homepageSectionCards = computed(() =>
  state.value.homepage
    .map((id) => cardMap.value.get(id)!)
    .filter((card) => card && matchesCard(card))
)

const otherSections = computed(() => {
  const sectionMap = new Map<string, (typeof cards)[number][]>()

  for (const card of cards) {
    const s = card.section ?? 'Pages'

    if (!sectionMap.has(s)) sectionMap.set(s, [])

    if (!homepageSet.value.has(card.id) && matchesCard(card))
      sectionMap.get(s)!.push(card)
  }

  return Array.from(sectionMap.entries())
    .map(([label, cards]) => ({ label, cards }))
    .filter((section) => !cardQuery.value.trim() || section.cards.length)
})

const dragging = ref<string | null>(null)
const dragTarget = ref<string | null>(null)
const cardListEl = ref<HTMLElement | null>(null)
const ghostPos = ref<{ x: number; y: number } | null>(null)

function onHandlePointerDown(e: PointerEvent, id: string) {
  e.preventDefault()
  dragging.value = id
  dragTarget.value = null
  ghostPos.value = { x: e.clientX, y: e.clientY }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onHandlePointerMove(e: PointerEvent) {
  if (!dragging.value) return

  ghostPos.value = { x: e.clientX, y: e.clientY }
  const items = cardListEl.value?.querySelectorAll<HTMLElement>('[data-card-id]')

  if (!items) return

  for (const item of items) {
    const rect = item.getBoundingClientRect()

    if (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    ) {
      const id = item.dataset.cardId!

      if (id !== dragging.value) dragTarget.value = id

      break
    }
  }
}

function onHandlePointerUp() {
  if (dragging.value && dragTarget.value) {
    const order = [...state.value.homepage]
    const from = order.indexOf(dragging.value)
    const to = order.indexOf(dragTarget.value)

    if (from !== -1 && to !== -1) {
      order.splice(from, 1)
      order.splice(to, 0, dragging.value)
      state.value.homepage = order
    }
  }

  dragging.value = null
  dragTarget.value = null
  ghostPos.value = null
}
</script>

<template>
  <HomeCardsPanel v-model:open="panelOpen" :mobile="isMobile" :return-focus="returnFocus">
    <div v-if="!isMobile" class="panel-head">
      <span class="panel-title">Customize Cards</span>
      <button class="close-btn" aria-label="Close" @click="panelOpen = false">
        <span class="i-hugeicons:x" />
      </button>
    </div>

    <div class="card-search">
      <label class="visually-hidden" for="home-card-search">Find cards</label>
      <span class="i-hugeicons-search-01" aria-hidden="true" />
      <input
        id="home-card-search"
        v-model="cardQuery"
        type="search"
        :placeholder="`Find cards (${matchingCount})`"
        autocomplete="off"
        spellcheck="false"
      />
      <button
        class="card-search-clear"
        type="button"
        aria-label="Clear card search"
        :disabled="!cardQuery"
        @click="cardQuery = ''"
      >
        <span class="i-hugeicons:x card-search-clear-icon" aria-hidden="true" />
      </button>
    </div>
    <p class="visually-hidden" role="status">
      {{ matchingCount === 1 ? '1 card matches' : `${matchingCount} cards match` }}
    </p>

    <div class="card-sections">
      <div v-if="homepageSectionCards.length || !cardQuery.trim()" class="section-label">
        Homepage
      </div>
      <ul
        v-if="homepageSectionCards.length || !cardQuery.trim()"
        ref="cardListEl"
        class="card-list"
        :class="panelGrid"
      >
        <li v-if="homepageSectionCards.length === 0" class="empty-box">
          <span class="empty-hint">No cards have been selected</span>
        </li>
        <li
          v-for="card in homepageSectionCards"
          :key="card.id"
          :data-card-id="card.id"
          class="card-row"
          :class="{
            'is-dragging': dragging === card.id,
            'is-over': dragTarget === card.id && dragging !== card.id
          }"
        >
          <span
            class="row-handle"
            aria-hidden="true"
            @pointerdown="!cardQuery.trim() && onHandlePointerDown($event, card.id)"
            @pointermove="onHandlePointerMove"
            @pointerup="onHandlePointerUp"
          >
            <span class="i-hugeicons:grip-vertical" />
          </span>
          <span class="row-icon" v-html="renderCardIcon(card.icon)" />
          <span class="row-name">{{ card.title }}</span>
          <button
            class="row-toggle active"
            :aria-label="`Remove ${card.title} from homepage`"
            @click="toggleCard(card.id)"
          >
            <span class="i-hugeicons:eye" />
          </button>
        </li>
      </ul>

      <template v-for="section in otherSections" :key="section.label">
        <div class="section-label">{{ section.label }}</div>
        <ul class="card-list" :class="panelGrid">
          <li v-if="section.cards.length === 0" class="empty-box">
            <span class="empty-hint">All cards from this section have been selected</span>
          </li>
          <li
            v-for="card in section.cards"
            :key="card.id"
            class="card-row card-row-unselected"
          >
            <span class="row-handle-spacer" aria-hidden="true" />
            <span class="row-icon" v-html="renderCardIcon(card.icon)" />
            <span class="row-name">{{ card.title }}</span>
            <button
              class="row-toggle"
              :aria-label="`Add ${card.title} to homepage`"
              @click="toggleCard(card.id)"
            >
              <span class="i-hugeicons:eye-off" />
            </button>
          </li>
        </ul>
      </template>
      <div v-if="matchingCount === 0" class="card-search-empty">
        <p>No cards match “{{ cardQuery.trim() }}”.</p>
        <button class="gear-btn" @click="cardQuery = ''">Clear search</button>
      </div>
    </div>

    <div class="panel-foot">
      <div class="foot-group">
        <button class="tool-btn" aria-label="Show all" @click="showAll">
          <span class="i-hugeicons:eye" />
        </button>
        <button class="tool-btn" aria-label="Hide all" @click="hideAll">
          <span class="i-hugeicons:eye-off" />
        </button>
        <button class="tool-btn" aria-label="Reset to default" @click="resetDefaults">
          <span class="i-hugeicons:refresh-ccw" />
        </button>
      </div>
      <div class="foot-group">
        <div class="settings-wrap">
          <div
            v-if="dropdownOpen"
            class="dropdown-overlay"
            @click="dropdownOpen = false"
          />
          <div v-if="dropdownOpen" ref="settingsDropdownEl" class="settings-dropdown">
            <div class="dropdown-section">
              <div class="dropdown-section-header">
                <span class="dropdown-label">
                  <span class="i-hugeicons:layout-list dropdown-label-icon" />
                  View
                </span>
                <button
                  type="button"
                  class="settings-help-btn"
                  :class="{ active: activeHelpSection === 'view' }"
                  aria-label="View help"
                  @click.stop="toggleHelpSection('view', $event)"
                  @mouseenter="onHelpEnter('view', $event)"
                  @mouseleave="onHelpLeave"
                >
                  <span
                    class="i-hugeicons:help-circle settings-help-icon"
                    aria-hidden="true"
                  />
                </button>
              </div>
              <div
                class="dropdown-group"
                :class="{ 'is-highlighted': activeHelpSection === 'view' }"
              >
                <SegmentedControl
                  v-model="viewMode"
                  :items="viewModeOptions"
                  aria-label="View"
                />
              </div>
            </div>
            <div class="dropdown-section">
              <div class="dropdown-section-header">
                <span class="dropdown-label">
                  <span class="i-hugeicons:columns-3-cog dropdown-label-icon" />
                  Columns
                </span>
                <button
                  type="button"
                  class="settings-help-btn"
                  :class="{ active: activeHelpSection === 'columns' }"
                  aria-label="Columns help"
                  @click.stop="toggleHelpSection('columns', $event)"
                  @mouseenter="onHelpEnter('columns', $event)"
                  @mouseleave="onHelpLeave"
                >
                  <span
                    class="i-hugeicons:help-circle settings-help-icon"
                    aria-hidden="true"
                  />
                </button>
              </div>
              <div
                class="dropdown-group"
                :class="{ 'is-highlighted': activeHelpSection === 'columns' }"
              >
                <SegmentedControl
                  v-model="columnMode"
                  :items="columnModeOptions"
                  aria-label="Columns"
                />
              </div>
            </div>
          </div>
          <button
            class="tool-btn"
            :class="{ 'is-active': dropdownOpen }"
            aria-label="Display settings"
            @click.stop="dropdownOpen = !dropdownOpen"
          >
            <span class="i-hugeicons:cog" />
          </button>
        </div>
      </div>
    </div>

    <template #overlay>
      <div class="home-cards-customizer-overlay" data-home-customizer>
        <Transition name="help-popup-fade">
          <div
            v-if="activeHelpSection && dropdownOpen"
            ref="helpPopupEl"
            class="home-help-popup"
            :style="{ top: helpPopupPos.top + 'px', left: helpPopupPos.left + 'px' }"
          >
            <template v-if="activeHelpSection === 'view'">
              <h4 class="sh-title">
                <span class="i-hugeicons:layout-list sh-title-icon" />
                View
              </h4>
              <p class="sh-desc">Controls how cards are displayed on the homepage.</p>
              <div class="sh-options">
                <div class="sh-option">
                  <strong>
                    <span class="i-hugeicons:grid-view sh-option-icon" />
                    Default
                  </strong>
                  <span>Full card with icon, title, and description.</span>
                </div>
                <div class="sh-option">
                  <strong>
                    <span class="i-hugeicons:rows-3 sh-option-icon" />
                    Mini
                  </strong>
                  <span>Compact row with icon and title only.</span>
                </div>
              </div>
            </template>
            <template v-else-if="activeHelpSection === 'columns'">
              <h4 class="sh-title">
                <span class="i-hugeicons:columns-3-cog sh-title-icon" />
                Columns
              </h4>
              <p class="sh-desc">Controls how many columns the card grid uses.</p>
              <div class="sh-options">
                <div class="sh-option">
                  <strong>
                    <span class="i-hugeicons:layout-2-column sh-option-icon" />
                    Default
                  </strong>
                  <span>Adapts automatically based on the number of cards.</span>
                </div>
                <div class="sh-option">
                  <strong>
                    <span class="i-hugeicons:layout-3-column sh-option-icon" />
                    Max
                  </strong>
                  <span
                    >Always uses the maximum number of columns based on screen
                    resolution.</span
                  >
                </div>
              </div>
            </template>
          </div>
        </Transition>

        <Transition name="ghost-fade">
          <div
            v-if="dragging && ghostPos"
            class="drag-ghost"
            :style="{ left: ghostPos.x + 'px', top: ghostPos.y + 'px' }"
          >
            <span class="row-icon" v-html="renderCardIcon(cardMap.get(dragging)!.icon)" />
            <span class="drag-ghost-name">{{ cardMap.get(dragging)?.title }}</span>
          </div>
        </Transition>
      </div>
    </template>
  </HomeCardsPanel>
</template>
