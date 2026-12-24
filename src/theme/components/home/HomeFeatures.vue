<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, type Component } from 'vue'
import type { HomeCard } from '../../../shared/constants'
import { getHomeCardsGrid } from '../../../shared/home-cards'
import { renderHomeCardsHtml } from '../../shared/link-card/card-markup'
import { createHomeCardsContext, provideHomeCardsContext } from './home-cards-context'

const props = defineProps<{ cards: HomeCard[] }>()

provideHomeCardsContext(createHomeCardsContext(props.cards))

const cardsHtml = computed(() => renderHomeCardsHtml(props.cards))
const defaultGrid = computed(() =>
  getHomeCardsGrid(props.cards.filter((card) => card.featured).length, 'default')
)

const mounted = ref(false)
const panelOpen = ref(false)
const panelButton = ref<HTMLButtonElement | null>(null)
const customizer = shallowRef<Component | null>(null)
const loadingCustomizer = ref(false)
let customizerPromise: Promise<void> | null = null

onMounted(() => {
  mounted.value = true
})

function loadCustomizer() {
  if (customizer.value) return Promise.resolve()

  if (!customizerPromise) {
    customizerPromise = import('./HomeCardsCustomizer.vue')
      .then((module) => {
        customizer.value = module.default
      })
      .catch((error) => {
        customizerPromise = null
        throw error
      })
  }

  return customizerPromise
}

function preloadCustomizer() {
  void loadCustomizer().catch(() => {})
}

async function openPanel() {
  panelOpen.value = true

  if (customizer.value) return

  loadingCustomizer.value = true

  try {
    await loadCustomizer()
  } catch {
    panelOpen.value = false
  } finally {
    loadingCustomizer.value = false
  }
}
</script>

<template>
  <div class="home-features" :class="{ 'is-mounted': mounted }">
    <div class="container">
      <div class="card-toolbar">
        <button
          ref="panelButton"
          class="gear-btn"
          :class="{ 'is-loading': loadingCustomizer }"
          aria-label="Customize cards"
          :aria-busy="loadingCustomizer ? 'true' : undefined"
          @click="openPanel"
          @pointerenter="preloadCustomizer"
          @pointerdown="preloadCustomizer"
          @focus="preloadCustomizer"
        >
          <span class="i-hugeicons:ellipsis" aria-hidden="true" />
        </button>
      </div>
      <div class="items" :class="defaultGrid" v-html="cardsHtml" />
    </div>

    <component
      :is="customizer"
      v-if="customizer"
      v-model:open="panelOpen"
      :return-focus="panelButton"
    />
  </div>
</template>

<style>
.home-features {
  position: relative;
  padding: 0 24px;
}

@media (min-width: 640px) {
  .home-features {
    padding: 0 48px;
  }
}

@media (min-width: 960px) {
  .home-features {
    padding: 0 64px;
  }
}

.home-features .container {
  position: relative;
  margin: 0 auto;
  max-width: 1152px;
}

.home-features .items {
  display: flex;
  flex-wrap: wrap;
  margin: -8px;
}

.home-features .item {
  padding: 8px;
  width: 100%;
}

.home-features .item.home-card-hidden {
  display: none;
}

@media (min-width: 640px) {
  html[data-home-grid='grid-2'] .home-features .item,
  html[data-home-grid='grid-4'] .home-features .item,
  html[data-home-grid='grid-6'] .home-features .item,
  html[data-home-grid='grid-max'] .home-features .item,
  html:not([data-home-grid]) .home-features .items.grid-2 .item,
  html:not([data-home-grid]) .home-features .items.grid-4 .item,
  html:not([data-home-grid]) .home-features .items.grid-6 .item,
  html:not([data-home-grid]) .home-features .items.grid-max .item {
    width: calc(100% / 2);
  }
}

@media (min-width: 768px) {
  html[data-home-grid='grid-2'] .home-features .item,
  html[data-home-grid='grid-4'] .home-features .item,
  html:not([data-home-grid]) .home-features .items.grid-2 .item,
  html:not([data-home-grid]) .home-features .items.grid-4 .item {
    width: calc(100% / 2);
  }

  html[data-home-grid='grid-3'] .home-features .item,
  html[data-home-grid='grid-6'] .home-features .item,
  html[data-home-grid='grid-max'] .home-features .item,
  html:not([data-home-grid]) .home-features .items.grid-3 .item,
  html:not([data-home-grid]) .home-features .items.grid-6 .item,
  html:not([data-home-grid]) .home-features .items.grid-max .item {
    width: calc(100% / 3);
  }
}

@media (min-width: 960px) {
  html[data-home-grid='grid-4'] .home-features .item,
  html[data-home-grid='grid-max'] .home-features .item,
  html:not([data-home-grid]) .home-features .items.grid-4 .item,
  html:not([data-home-grid]) .home-features .items.grid-max .item {
    width: calc(100% / 4);
  }
}

.home-features .card {
  display: block;
  border: 2px solid #3d3d3d;
  border-radius: 12px;
  height: 100%;
  background-color: var(--wotaku-c-bg-soft);
  transition:
    border-color 0.25s,
    background-color 0.25s;
  text-decoration: none;
  color: inherit;
}

.home-features .card:hover {
  border-color: var(--wotaku-c-brand-1);
}

.home-features .card:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: 3px;
}

.home-features .card:active {
  transform: none;
}

.home-features .box {
  display: flex;
  flex-direction: column;
  padding: 24px;
  height: 100%;
}

.home-features .icon {
  display: flex;
  justify-content: center;
  align-items: center;
  margin-bottom: 20px;
  border-radius: 6px;
  background-color: var(--wotaku-c-default-soft);
  width: 48px;
  height: 48px;
  font-size: 27px;
  transition: background-color 0.25s;
}

.home-features .title {
  line-height: 24px;
  font-size: 16px;
  font-weight: 600;
}

.home-features .details {
  flex-grow: 1;
  padding-top: 8px;
  line-height: 24px;
  font-size: 14px;
  font-weight: 500;
  color: var(--wotaku-c-text-2);
}

html.home-view-mini .home-features .box {
  flex-direction: row;
  align-items: center;
  padding: 12px 16px;
  gap: 12px;
}

html.home-view-mini .home-features .icon {
  width: 32px;
  height: 32px;
  font-size: 18px;
  margin-bottom: 0;
  flex-shrink: 0;
}

html.home-view-mini .home-features .title {
  font-size: 14px;
  line-height: 1.3;
}

html.home-view-mini .home-features .details {
  display: none;
}

.home-features .card-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 4px;
}

.gear-btn {
  background: none;
  border: none;
  padding: 4px;
  color: var(--wotaku-c-text-2);
  font-size: 18px;
  cursor: pointer;
  transition:
    color 0.2s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.2s;
  display: flex;
  align-items: center;
}

.gear-btn:hover {
  color: var(--wotaku-c-text-1);
}

.gear-btn:active {
  transform: scale(0.94);
}

.gear-btn.is-loading {
  opacity: 0.55;
  cursor: progress;
}

html.effects-disabled .gear-btn {
  transition: none;
}

html.effects-disabled .gear-btn:active {
  transform: none;
}

@media (max-width: 767px) {
  .gear-btn {
    min-width: 40px;
    min-height: 40px;
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-features .card,
  .home-features .icon,
  .gear-btn {
    transition: none;
  }
}
</style>
