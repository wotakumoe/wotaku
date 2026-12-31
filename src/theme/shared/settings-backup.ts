/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { AppearancePreference } from '../../shared/appearance.ts'
import { APPEARANCE_KEY } from '../../shared/client.ts'
import { homeCards } from '../../shared/constants.ts'
import {
  DEFAULT_HOME_CARD_PREFS,
  HOME_CARDS_PREFS_KEY,
  HOME_CARDS_STORAGE_KEY,
  normalizeHomepage,
  type HomeCardColumnMode,
  type HomeCardPrefs,
  type HomeCardViewMode
} from '../../shared/home-cards.ts'
import { accentPalettes } from './accent-palettes'
import {
  AccentBgStorageKey,
  AccentBgStrengthStorageKey,
  AccentColorStorageKey,
  BookmarksEnabledKey,
  BookmarksStorageKey,
  CompactBarFloatStorageKey,
  CompactBarPinnedStorageKey,
  CompactBarStorageKey,
  CompactTableStorageKey,
  TableStripedStorageKey,
  EffectsStorageKey,
  FaviconsStorageKey,
  GoToTopEnabledKey,
  GoToTopProgressKey,
  MobileMenuTabsStorageKey,
  MobileNavFloatingStorageKey,
  MobileNavPinnedStorageKey,
  SearchDetailedListStorageKey,
  SearchHighlightStorageKey,
  SearchModeStorageKey,
  SearchPreloadStorageKey,
  SearchRibbonStorageKey,
  SearchSaveHistoryStorageKey,
  SearchShortPathStorageKey
} from './constants'
import type {
  RibbonStyle,
  SearchExcerptPreload,
  SearchResultHighlightMode,
  SearchSortMode
} from './search-state'

export const SETTINGS_BACKUP_FORMAT = 'wotaku-settings'
export const SETTINGS_BACKUP_VERSION = 1

export interface SettingsBookmark {
  title: string
  path: string
  anchor: string
}

export interface SettingsBackupSettings {
  appearance: AppearancePreference
  accentColor: string
  accentBackground: boolean
  accentBackgroundStrength: number
  favicons: boolean
  effects: boolean
  bookmarksEnabled: boolean
  compactBar: boolean
  compactBarFloat: boolean
  compactBarPinned: boolean
  compactTable: boolean
  tableStriped: boolean
  mobileNavTabs: boolean
  mobileNavPinned: boolean
  mobileNavFloating: boolean
  goToTopEnabled: boolean
  goToTopProgress: number
  searchMode: SearchSortMode
  searchHighlight: SearchResultHighlightMode
  searchSaveHistory: boolean
  searchPreload: SearchExcerptPreload
  searchRibbon: RibbonStyle
  searchDetailedList: boolean
  searchShortPath: boolean
  homeCards: string[]
  homeCardColumns: HomeCardColumnMode
  homeCardView: HomeCardViewMode
}

export interface SettingsBackup {
  format: typeof SETTINGS_BACKUP_FORMAT
  version: number
  settings: SettingsBackupSettings
  bookmarks?: SettingsBookmark[]
}

export interface ExportedSettingsBackup {
  format: typeof SETTINGS_BACKUP_FORMAT
  version: number
  settings: Partial<SettingsBackupSettings>
  bookmarks: SettingsBookmark[]
}

export type SettingsBackupParseResult =
  | { ok: true; backup: SettingsBackup }
  | { ok: false; error: string }

export type SettingsBackupApplyResult = { ok: true } | { ok: false; error: string }

type ParseResult = { ok: true; value: unknown } | { ok: false }

interface SettingDefinition {
  label: string
  fallback: unknown
  read(storage: Storage | null): unknown
  write(storage: Storage, value: unknown): void
  parse(value: unknown): ParseResult
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) return storage

  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function readItem(storage: Storage | null, key: string): string | null {
  if (!storage) return null

  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

function writeItem(storage: Storage, key: string, value: string) {
  storage.setItem(key, value)
}

function defineSetting<T>(definition: {
  label: string
  fallback: T
  read(storage: Storage | null): T
  write(storage: Storage, value: T): void
  parse(value: unknown): T | null
}): SettingDefinition {
  return {
    label: definition.label,
    fallback: definition.fallback,
    read: (storage) => definition.read(storage),
    write: (storage, value) => definition.write(storage, value as T),
    parse: (value) => {
      const parsed = definition.parse(value)
      return parsed === null ? { ok: false } : { ok: true, value: parsed }
    }
  }
}

function rawChoiceSetting<T extends string>(options: {
  key: string
  label: string
  choices: readonly T[]
  fallback: T
}): SettingDefinition {
  return defineSetting<T>({
    label: options.label,
    fallback: options.fallback,
    read: (storage) => {
      const raw = readItem(storage, options.key)
      return raw !== null && options.choices.includes(raw as T)
        ? (raw as T)
        : options.fallback
    },
    write: (storage, value) => writeItem(storage, options.key, value),
    parse: (value) =>
      typeof value === 'string' && options.choices.includes(value as T)
        ? (value as T)
        : null
  })
}

function onOffSetting(options: {
  key: string
  label: string
  fallback: boolean
}): SettingDefinition {
  return defineSetting<boolean>({
    label: options.label,
    fallback: options.fallback,
    read: (storage) => {
      const raw = readItem(storage, options.key)
      if (raw === 'on') return true
      if (raw === 'off') return false
      return options.fallback
    },
    write: (storage, value) => writeItem(storage, options.key, value ? 'on' : 'off'),
    parse: (value) => (typeof value === 'boolean' ? value : null)
  })
}

function rawBooleanSetting(options: {
  key: string
  label: string
  fallback: boolean
}): SettingDefinition {
  return defineSetting<boolean>({
    label: options.label,
    fallback: options.fallback,
    read: (storage) => {
      const raw = readItem(storage, options.key)
      if (raw === 'true') return true
      if (raw === 'false') return false
      return options.fallback
    },
    write: (storage, value) => writeItem(storage, options.key, value ? 'true' : 'false'),
    parse: (value) => (typeof value === 'boolean' ? value : null)
  })
}

function rawRangeSetting(options: {
  key: string
  label: string
  min: number
  max: number
  fallback: number
}): SettingDefinition {
  const normalize = (value: number) =>
    Math.min(options.max, Math.max(options.min, Math.round(value)))

  return defineSetting<number>({
    label: options.label,
    fallback: options.fallback,
    read: (storage) => {
      const raw = readItem(storage, options.key)
      if (raw === null || raw.trim() === '') return options.fallback
      const parsed = Number(raw)
      return Number.isFinite(parsed) ? normalize(parsed) : options.fallback
    },
    write: (storage, value) => writeItem(storage, options.key, String(normalize(value))),
    parse: (value) =>
      typeof value === 'number' && Number.isFinite(value) ? normalize(value) : null
  })
}

function jsonValueSetting<T>(options: {
  key: string
  label: string
  fallback: T
  parseValue(value: unknown): T | null
}): SettingDefinition {
  return defineSetting<T>({
    label: options.label,
    fallback: options.fallback,
    read: (storage) => {
      const raw = readItem(storage, options.key)
      if (raw === null) return options.fallback

      try {
        return options.parseValue(JSON.parse(raw)) ?? options.fallback
      } catch {
        return options.fallback
      }
    },
    write: (storage, value) => writeItem(storage, options.key, JSON.stringify(value)),
    parse: (value) => options.parseValue(value)
  })
}

function jsonChoiceSetting<T extends string>(options: {
  key: string
  label: string
  choices: readonly T[]
  fallback: T
}): SettingDefinition {
  return jsonValueSetting<T>({
    key: options.key,
    label: options.label,
    fallback: options.fallback,
    parseValue: (value) =>
      typeof value === 'string' && options.choices.includes(value as T)
        ? (value as T)
        : null
  })
}

function jsonBooleanSetting(options: {
  key: string
  label: string
  fallback: boolean
}): SettingDefinition {
  return jsonValueSetting<boolean>({
    key: options.key,
    label: options.label,
    fallback: options.fallback,
    parseValue: (value) => (typeof value === 'boolean' ? value : null)
  })
}

const defaultHomeCards = homeCards.filter((card) => card.featured).map((card) => card.id)

function readHomeCards(storage: Storage | null): string[] {
  const raw = readItem(storage, HOME_CARDS_STORAGE_KEY)
  if (raw === null) return [...defaultHomeCards]

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return [...defaultHomeCards]

    const homepage = parsed.homepage
    if (homepage == null) return []
    if (!Array.isArray(homepage)) return [...defaultHomeCards]

    return normalizeHomepage(homepage, homeCards) ?? []
  } catch {
    return [...defaultHomeCards]
  }
}

function readHomePreferences(storage: Storage | null): HomeCardPrefs {
  const raw = readItem(storage, HOME_CARDS_PREFS_KEY)
  if (!raw) return { ...DEFAULT_HOME_CARD_PREFS }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return { ...DEFAULT_HOME_CARD_PREFS }

    return {
      columnMode: parsed.columnMode === 'max' ? 'max' : 'default',
      viewMode: parsed.viewMode === 'mini' ? 'mini' : 'default'
    }
  } catch {
    return { ...DEFAULT_HOME_CARD_PREFS }
  }
}

function parseBookmarks(value: unknown): SettingsBookmark[] | null {
  if (!Array.isArray(value)) return null

  const seen = new Set<string>()
  const result: SettingsBookmark[] = []

  for (const entry of value) {
    if (!isRecord(entry)) continue

    const { title, path, anchor } = entry
    if (
      typeof title !== 'string' ||
      typeof path !== 'string' ||
      typeof anchor !== 'string'
    )
      continue
    if (!path.trim() || !anchor.trim()) continue

    const key = `${path}\0${anchor}`
    if (seen.has(key)) continue

    seen.add(key)
    result.push({ title, path, anchor })
  }

  return result
}

function readBookmarks(storage: Storage | null): SettingsBookmark[] {
  const raw = readItem(storage, BookmarksStorageKey)
  if (raw === null) return []

  try {
    return parseBookmarks(JSON.parse(raw)) ?? []
  } catch {
    return []
  }
}

const settingsDefinitions: Record<keyof SettingsBackupSettings, SettingDefinition> = {
  appearance: rawChoiceSetting<AppearancePreference>({
    key: APPEARANCE_KEY,
    label: 'appearance',
    choices: ['auto', 'light', 'dark'],
    fallback: 'auto'
  }),
  accentColor: rawChoiceSetting({
    key: AccentColorStorageKey,
    label: 'accent color',
    choices: Object.keys(accentPalettes),
    fallback: 'ayanami'
  }),
  accentBackground: rawBooleanSetting({
    key: AccentBgStorageKey,
    label: 'accent background',
    fallback: false
  }),
  accentBackgroundStrength: rawRangeSetting({
    key: AccentBgStrengthStorageKey,
    label: 'accent background strength',
    min: 1,
    max: 100,
    fallback: 60
  }),
  favicons: onOffSetting({
    key: FaviconsStorageKey,
    label: 'favicons',
    fallback: false
  }),
  effects: onOffSetting({
    key: EffectsStorageKey,
    label: 'effects',
    fallback: true
  }),
  bookmarksEnabled: onOffSetting({
    key: BookmarksEnabledKey,
    label: 'bookmarks visibility',
    fallback: true
  }),
  compactBar: onOffSetting({
    key: CompactBarStorageKey,
    label: 'compact bar',
    fallback: false
  }),
  compactBarFloat: onOffSetting({
    key: CompactBarFloatStorageKey,
    label: 'float compact bar',
    fallback: false
  }),
  compactBarPinned: onOffSetting({
    key: CompactBarPinnedStorageKey,
    label: 'pin sidebar',
    fallback: false
  }),
  compactTable: onOffSetting({
    key: CompactTableStorageKey,
    label: 'compact table',
    fallback: true
  }),
  tableStriped: onOffSetting({
    key: TableStripedStorageKey,
    label: 'alternating row colors',
    fallback: false
  }),
  mobileNavTabs: rawBooleanSetting({
    key: MobileMenuTabsStorageKey,
    label: 'navigation layout',
    fallback: true
  }),
  mobileNavPinned: rawBooleanSetting({
    key: MobileNavPinnedStorageKey,
    label: 'pinned navbar',
    fallback: false
  }),
  mobileNavFloating: rawBooleanSetting({
    key: MobileNavFloatingStorageKey,
    label: 'floating navbar',
    fallback: true
  }),
  goToTopEnabled: onOffSetting({
    key: GoToTopEnabledKey,
    label: 'go to top',
    fallback: true
  }),
  goToTopProgress: rawRangeSetting({
    key: GoToTopProgressKey,
    label: 'go to top threshold',
    min: 1,
    max: 100,
    fallback: 40
  }),
  searchMode: jsonChoiceSetting<SearchSortMode>({
    key: SearchModeStorageKey,
    label: 'search mode',
    choices: ['exact', 'fuzzy', 'url'],
    fallback: 'exact'
  }),
  searchHighlight: jsonChoiceSetting<SearchResultHighlightMode>({
    key: SearchHighlightStorageKey,
    label: 'search highlight',
    choices: ['off', 'soft', 'solid'],
    fallback: 'off'
  }),
  searchSaveHistory: jsonBooleanSetting({
    key: SearchSaveHistoryStorageKey,
    label: 'search history preference',
    fallback: false
  }),
  searchPreload: jsonChoiceSetting<SearchExcerptPreload>({
    key: SearchPreloadStorageKey,
    label: 'search preload',
    choices: ['off', 'next', 'all'],
    fallback: 'off'
  }),
  searchRibbon: jsonChoiceSetting<RibbonStyle>({
    key: SearchRibbonStorageKey,
    label: 'search ribbon',
    choices: ['list', 'tabs'],
    fallback: 'list'
  }),
  searchDetailedList: jsonBooleanSetting({
    key: SearchDetailedListStorageKey,
    label: 'search result view',
    fallback: true
  }),
  searchShortPath: jsonBooleanSetting({
    key: SearchShortPathStorageKey,
    label: 'search short path',
    fallback: false
  }),
  homeCards: defineSetting<string[]>({
    label: 'homepage cards',
    fallback: defaultHomeCards,
    read: readHomeCards,
    write: (storage, value) =>
      writeItem(storage, HOME_CARDS_STORAGE_KEY, JSON.stringify({ homepage: value })),
    parse: (value) =>
      Array.isArray(value) ? (normalizeHomepage(value, homeCards) ?? []) : null
  }),
  homeCardColumns: defineSetting<HomeCardColumnMode>({
    label: 'homepage card columns',
    fallback: DEFAULT_HOME_CARD_PREFS.columnMode,
    read: (storage) => readHomePreferences(storage).columnMode,
    write: (storage, value) => {
      const current = readHomePreferences(storage)
      writeItem(
        storage,
        HOME_CARDS_PREFS_KEY,
        JSON.stringify({ ...current, columnMode: value })
      )
    },
    parse: (value) => (value === 'default' || value === 'max' ? value : null)
  }),
  homeCardView: defineSetting<HomeCardViewMode>({
    label: 'homepage card view',
    fallback: DEFAULT_HOME_CARD_PREFS.viewMode,
    read: (storage) => readHomePreferences(storage).viewMode,
    write: (storage, value) => {
      const current = readHomePreferences(storage)
      writeItem(
        storage,
        HOME_CARDS_PREFS_KEY,
        JSON.stringify({ ...current, viewMode: value })
      )
    },
    parse: (value) => (value === 'default' || value === 'mini' ? value : null)
  })
}

export function createSettingsBackup(storage?: Storage): ExportedSettingsBackup {
  const store = resolveStorage(storage)
  const settings: Record<string, unknown> = {}

  for (const [key, definition] of Object.entries(settingsDefinitions)) {
    const value = definition.read(store)

    // Missing settings restore defaults on import, so defaults can be omitted.
    if (JSON.stringify(value) === JSON.stringify(definition.fallback)) continue

    settings[key] = value
  }

  return {
    format: SETTINGS_BACKUP_FORMAT,
    version: SETTINGS_BACKUP_VERSION,
    // Keep bookmarks even when empty so importing clears them instead of preserving them.
    settings: settings as Partial<SettingsBackupSettings>,
    bookmarks: readBookmarks(store)
  }
}

export function parseSettingsBackup(text: string): SettingsBackupParseResult {
  let payload: unknown

  try {
    payload = JSON.parse(text)
  } catch {
    return { ok: false, error: "Clipboard doesn't contain valid JSON." }
  }

  if (!isRecord(payload) || payload.format !== SETTINGS_BACKUP_FORMAT) {
    return {
      ok: false,
      error: "Clipboard doesn't contain a Wotaku settings backup."
    }
  }

  if (payload.version !== SETTINGS_BACKUP_VERSION) {
    if (
      typeof payload.version === 'number' &&
      Number.isInteger(payload.version) &&
      payload.version > SETTINGS_BACKUP_VERSION
    ) {
      return {
        ok: false,
        error: 'This backup was made by a newer version of Wotaku.'
      }
    }

    return { ok: false, error: "This backup version isn't supported." }
  }

  if (!isRecord(payload.settings)) {
    return { ok: false, error: 'This backup is missing its settings.' }
  }

  const settings: Record<string, unknown> = {}

  for (const [key, definition] of Object.entries(settingsDefinitions)) {
    const raw = payload.settings[key]

    if (raw === undefined) {
      settings[key] = definition.fallback
      continue
    }

    const parsed = definition.parse(raw)
    if (!parsed.ok) {
      return {
        ok: false,
        error: `This backup has an invalid ${definition.label} value.`
      }
    }

    settings[key] = parsed.value
  }

  let bookmarks: SettingsBookmark[] | undefined

  if ('bookmarks' in payload && payload.bookmarks !== undefined) {
    const parsedBookmarks = parseBookmarks(payload.bookmarks)
    if (parsedBookmarks === null) {
      return { ok: false, error: 'This backup has an invalid bookmarks list.' }
    }

    bookmarks = parsedBookmarks
  }

  return {
    ok: true,
    backup: {
      format: SETTINGS_BACKUP_FORMAT,
      version: SETTINGS_BACKUP_VERSION,
      settings: settings as unknown as SettingsBackupSettings,
      ...(bookmarks !== undefined ? { bookmarks } : {})
    }
  }
}

export function applySettingsBackup(
  backup: SettingsBackup,
  storage?: Storage
): SettingsBackupApplyResult {
  const store = resolveStorage(storage)

  if (!store) {
    return {
      ok: false,
      error: "Settings can't be saved because browser storage is unavailable."
    }
  }

  try {
    const values = backup.settings as unknown as Record<string, unknown>

    for (const [key, definition] of Object.entries(settingsDefinitions)) {
      definition.write(store, values[key])
    }

    if (backup.bookmarks !== undefined) {
      writeItem(
        store,
        BookmarksStorageKey,
        JSON.stringify(parseBookmarks(backup.bookmarks) ?? [])
      )
    }

    return { ok: true }
  } catch {
    return {
      ok: false,
      error:
        "Couldn't save the imported settings. Check browser storage permissions and try again."
    }
  }
}
