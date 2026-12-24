/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { HomeCard } from './constants.ts'

export const HOME_CARDS_STORAGE_KEY = 'wotaku-home-cards-v3'
export const HOME_CARDS_PREFS_KEY = 'wotaku-home-prefs-v1'
export const HOME_CARDS_STYLE_ID = 'wotaku-home-cards-style'

export type HomeCardColumnMode = 'default' | 'max'
export type HomeCardViewMode = 'default' | 'mini'

export interface HomeCardState {
  homepage: string[]
}

export interface HomeCardPrefs {
  columnMode: HomeCardColumnMode
  viewMode: HomeCardViewMode
}

export const DEFAULT_HOME_CARD_PREFS: HomeCardPrefs = {
  columnMode: 'default',
  viewMode: 'default'
}

export function defaultHomeState(cards: HomeCard[]): HomeCardState {
  return {
    homepage: cards.filter((card) => card.featured).map((card) => card.id)
  }
}

export function normalizeHomepage(homepage: unknown, cards: HomeCard[]): string[] | null {
  if (!Array.isArray(homepage)) return null

  const valid = new Set(cards.map((card) => card.id))
  const seen = new Set<string>()
  const result: string[] = []

  for (const id of homepage) {
    if (typeof id !== 'string' || !valid.has(id) || seen.has(id)) continue

    seen.add(id)
    result.push(id)
  }

  return result
}

export function loadHomeState(cards: HomeCard[]): HomeCardState {
  if (typeof window === 'undefined') return defaultHomeState(cards)

  try {
    const raw = localStorage.getItem(HOME_CARDS_STORAGE_KEY)

    if (!raw) return defaultHomeState(cards)

    const parsed: unknown = JSON.parse(raw)

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaultHomeState(cards)
    }

    const homepage = (parsed as { homepage?: unknown }).homepage

    if (homepage == null) return { homepage: [] }
    if (!Array.isArray(homepage)) return defaultHomeState(cards)

    return { homepage: normalizeHomepage(homepage, cards) ?? [] }
  } catch {
    return defaultHomeState(cards)
  }
}

export function loadHomePrefs(): HomeCardPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_HOME_CARD_PREFS }

  try {
    const raw = localStorage.getItem(HOME_CARDS_PREFS_KEY)
    const parsed: unknown = JSON.parse(raw ?? '{}')

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_HOME_CARD_PREFS }
    }

    const prefs = parsed as Partial<HomeCardPrefs>

    return {
      columnMode: prefs.columnMode === 'max' ? 'max' : 'default',
      viewMode: prefs.viewMode === 'mini' ? 'mini' : 'default'
    }
  } catch {
    return { ...DEFAULT_HOME_CARD_PREFS }
  }
}

export function saveHomeState(state: HomeCardState) {
  try {
    localStorage.setItem(HOME_CARDS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore unavailable storage (private mode, quota).
  }
}

export function saveHomePrefs(prefs: HomeCardPrefs) {
  try {
    localStorage.setItem(HOME_CARDS_PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore unavailable storage (private mode, quota).
  }
}

export function getHomeCardsGrid(
  count: number,
  columnMode: HomeCardColumnMode
): string | undefined {
  if (count === 0) return undefined
  if (columnMode === 'max') return 'grid-max'
  if (count === 2) return 'grid-2'
  if (count === 3) return 'grid-3'
  if (count % 3 === 0) return 'grid-6'
  if (count > 3) return 'grid-4'
  return undefined
}

export function escapeCardHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const HOME_CARD_SELECTOR_PREFIX =
  'html.home-cards-custom .home-features .item[data-card-id="'

function cardSelector(id: string) {
  return `${HOME_CARD_SELECTOR_PREFIX}${id}"]`
}

export function getHomeCardsCss(state: HomeCardState, cards: HomeCard[]) {
  const homepage = normalizeHomepage(state.homepage, cards) ?? []
  const defaults = cards.filter((card) => card.featured).map((card) => card.id)

  const isDefault =
    homepage.length === defaults.length &&
    homepage.every((id, index) => id === defaults[index])

  if (isDefault) return ''

  const selected = new Set(homepage)
  const rules: string[] = []

  for (let index = 0; index < homepage.length; index++) {
    rules.push(`${cardSelector(homepage[index])}{display:block;order:${index}}`)
  }

  for (const id of defaults) {
    if (!selected.has(id)) rules.push(`${cardSelector(id)}{display:none}`)
  }

  return rules.join('')
}

export function applyHomeCardsVisuals(
  state: HomeCardState,
  prefs: HomeCardPrefs,
  cards: HomeCard[]
) {
  if (typeof document === 'undefined') return

  const root = document.documentElement
  const homepage = normalizeHomepage(state.homepage, cards) ?? []
  const grid = getHomeCardsGrid(homepage.length, prefs.columnMode)
  const css = getHomeCardsCss({ homepage }, cards)
  const custom = css.length > 0

  root.setAttribute('data-home-grid', grid ?? 'single')
  root.classList.toggle('home-view-mini', prefs.viewMode === 'mini')
  root.classList.toggle('home-cards-custom', custom)

  let style = document.getElementById(HOME_CARDS_STYLE_ID) as HTMLStyleElement | null

  if (!custom) {
    style?.remove()
  } else {
    if (!style) {
      style = document.createElement('style')
      style.id = HOME_CARDS_STYLE_ID
      document.head.appendChild(style)
    }

    if (style.textContent !== css) style.textContent = css
  }

  const container = document.querySelector<HTMLElement>('.home-features .items')

  if (!container) return

  const current = Array.from(container.children)
  const byId = new Map<string, Element>()

  for (const item of current) {
    const id = (item as HTMLElement).dataset?.cardId
    if (id) byId.set(id, item)
  }

  const ordered: Element[] = []

  for (const id of homepage) {
    const item = byId.get(id)
    if (!item) continue
    ordered.push(item)
    byId.delete(id)
  }

  const selected = new Set(ordered)
  const currentSelected = current.filter((item) => selected.has(item))
  const orderMatches =
    currentSelected.length === ordered.length &&
    currentSelected.every((item, index) => item === ordered[index])

  if (!orderMatches) container.prepend(...ordered)
}

function scriptJson(value: unknown) {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
}

function dedentScript(script: string) {
  const lines = script.replace(/^\n/, '').replace(/\s+$/, '').split('\n')
  const indent = Math.min(
    ...lines
      .filter((line) => line.trim().length > 0)
      .map((line) => line.length - line.trimStart().length)
  )

  return lines.map((line) => line.slice(indent)).join('\n')
}

/** Pre-paint script for stored card preferences; keep it dependency-free. */
export function createHomeCardsHeadScript(cards: HomeCard[]) {
  const cardIds = scriptJson(cards.map((card) => card.id))
  const defaultIds = scriptJson(
    cards.filter((card) => card.featured).map((card) => card.id)
  )
  const storageKey = scriptJson(HOME_CARDS_STORAGE_KEY)
  const prefsKey = scriptJson(HOME_CARDS_PREFS_KEY)
  const styleId = scriptJson(HOME_CARDS_STYLE_ID)
  const selectorPrefix = scriptJson(HOME_CARD_SELECTOR_PREFIX)

  return dedentScript(`
    (() => {
      try {
        const cardIds = ${cardIds}
        const defaultIds = ${defaultIds}
        const allowedIds = new Set(cardIds)

        const normalizeHomepage = (list) => {
          if (!Array.isArray(list)) return null

          const seen = new Set()
          const result = []

          for (const id of list) {
            if (typeof id !== 'string' || !allowedIds.has(id) || seen.has(id)) continue

            seen.add(id)
            result.push(id)
          }

          return result
        }

        const getGridClass = (count, columnMode) => {
          if (count === 0) return ''
          if (columnMode === 'max') return 'grid-max'
          if (count === 2) return 'grid-2'
          if (count === 3) return 'grid-3'
          if (count % 3 === 0) return 'grid-6'
          if (count > 3) return 'grid-4'
          return ''
        }

        let homepage = defaultIds.slice()
        const rawHomepage = localStorage.getItem(${storageKey})

        if (rawHomepage) {
          try {
            const parsed = JSON.parse(rawHomepage)

            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              homepage = defaultIds.slice()
            } else if (parsed.homepage == null) {
              homepage = []
            } else {
              const normalized = normalizeHomepage(parsed.homepage)
              homepage = normalized === null ? defaultIds.slice() : normalized
            }
          } catch {
            homepage = defaultIds.slice()
          }
        }

        let columnMode = 'default'
        let viewMode = 'default'

        try {
          const prefs = JSON.parse(localStorage.getItem(${prefsKey}) || '{}')

          if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)) {
            if (prefs.columnMode === 'max') columnMode = 'max'
            if (prefs.viewMode === 'mini') viewMode = 'mini'
          }
        } catch {}

        const root = document.documentElement
        const grid = getGridClass(homepage.length, columnMode)

        root.setAttribute('data-home-grid', grid || 'single')
        root.classList.toggle('home-view-mini', viewMode === 'mini')

        const isDefault =
          homepage.length === defaultIds.length &&
          homepage.every((id, index) => id === defaultIds[index])

        if (isDefault) return

        const cardSelector = (id) => ${selectorPrefix} + id + '"]'
        const selected = new Set(homepage)
        const rules = homepage.map(
          (id, index) => cardSelector(id) + '{display:block;order:' + index + '}'
        )

        for (const id of defaultIds) {
          if (!selected.has(id)) rules.push(cardSelector(id) + '{display:none}')
        }

        const style = document.createElement('style')

        style.id = ${styleId}
        style.textContent = rules.join('')
        document.head.appendChild(style)
        root.classList.add('home-cards-custom')
      } catch {}
    })()
  `)
}
