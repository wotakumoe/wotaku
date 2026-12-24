/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import {
  computed,
  inject,
  onMounted,
  provide,
  ref,
  watch,
  type ComputedRef,
  type InjectionKey,
  type Ref
} from 'vue'
import type { HomeCard } from '../../../shared/constants.ts'
import {
  applyHomeCardsVisuals,
  defaultHomeState,
  getHomeCardsGrid,
  loadHomePrefs,
  loadHomeState,
  normalizeHomepage,
  saveHomePrefs,
  saveHomeState,
  type HomeCardColumnMode,
  type HomeCardPrefs,
  type HomeCardState,
  type HomeCardViewMode
} from '../../../shared/home-cards.ts'

export interface HomeCardsContext {
  cards: HomeCard[]
  state: Ref<HomeCardState>
  columnMode: Ref<HomeCardColumnMode>
  viewMode: Ref<HomeCardViewMode>
  homepageSet: ComputedRef<Set<string>>
  panelGrid: ComputedRef<string | undefined>
  toggleCard: (id: string) => void
  showAll: () => void
  hideAll: () => void
  resetDefaults: () => void
}

const HOME_CARDS_CONTEXT: InjectionKey<HomeCardsContext> = Symbol('home-cards')

export function createHomeCardsContext(cards: HomeCard[]): HomeCardsContext {
  const defaults = defaultHomeState(cards)
  const state = ref<HomeCardState>(defaults)
  const columnMode = ref<HomeCardColumnMode>('default')
  const viewMode = ref<HomeCardViewMode>('default')
  let ready = false

  const getPrefs = (): HomeCardPrefs => ({
    columnMode: columnMode.value,
    viewMode: viewMode.value
  })

  if (typeof window !== 'undefined') {
    state.value = loadHomeState(cards)
    const prefs = loadHomePrefs()
    columnMode.value = prefs.columnMode
    viewMode.value = prefs.viewMode
    ready = true

    onMounted(() => {
      applyHomeCardsVisuals(state.value, getPrefs(), cards)
    })

    watch(
      state,
      () => {
        if (!ready) return
        saveHomeState(state.value)
        applyHomeCardsVisuals(state.value, getPrefs(), cards)
      },
      { deep: true, flush: 'sync' }
    )

    watch(
      [columnMode, viewMode],
      () => {
        if (!ready) return
        saveHomePrefs(getPrefs())
        applyHomeCardsVisuals(state.value, getPrefs(), cards)
      },
      { flush: 'sync' }
    )
  }

  const homepageSet = computed(
    () => new Set(normalizeHomepage(state.value.homepage, cards) ?? [])
  )

  const panelGrid = computed(() => getHomeCardsGrid(cards.length, columnMode.value))

  function setHomepage(homepage: string[]) {
    state.value = { homepage }
  }

  function toggleCard(id: string) {
    if (homepageSet.value.has(id)) {
      setHomepage(state.value.homepage.filter((cardId) => cardId !== id))
    } else {
      setHomepage([...state.value.homepage, id])
    }
  }

  function showAll() {
    const current = homepageSet.value
    const toAdd = cards.filter((card) => !current.has(card.id)).map((card) => card.id)
    setHomepage([...state.value.homepage, ...toAdd])
  }

  function hideAll() {
    setHomepage([])
  }

  function resetDefaults() {
    state.value = defaultHomeState(cards)
    columnMode.value = 'default'
    viewMode.value = 'default'
  }

  return {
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
  }
}

export function provideHomeCardsContext(context: HomeCardsContext) {
  provide(HOME_CARDS_CONTEXT, context)
  return context
}

export function useHomeCardsContext() {
  const context = inject(HOME_CARDS_CONTEXT)

  if (!context) throw new Error('Home card context is missing')

  return context
}
