import { describe, expect, test } from 'vitest'
import { homeCards } from '../src/shared/constants.ts'
import { defaultHomeState } from '../src/shared/home-cards.ts'
import {
  applySettingsBackup,
  createSettingsBackup,
  parseSettingsBackup,
  SETTINGS_BACKUP_FORMAT,
  SETTINGS_BACKUP_VERSION,
  type SettingsBackupSettings
} from '../src/theme/shared/settings-backup.ts'

class MemoryStorage implements Storage {
  private data = new Map<string, string>()

  get length() {
    return this.data.size
  }

  clear() {
    this.data.clear()
  }

  getItem(key: string) {
    return this.data.get(key) ?? null
  }

  key(index: number) {
    return [...this.data.keys()][index] ?? null
  }

  removeItem(key: string) {
    this.data.delete(key)
  }

  setItem(key: string, value: string) {
    this.data.set(key, String(value))
  }
}

const ENVELOPE = {
  format: SETTINGS_BACKUP_FORMAT,
  version: SETTINGS_BACKUP_VERSION
}

function backupPayload(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    ...ENVELOPE,
    settings: {},
    bookmarks: [],
    ...overrides
  })
}

const DEFAULT_SETTINGS: SettingsBackupSettings = {
  appearance: 'auto',
  accentColor: 'ayanami',
  accentBackground: false,
  accentBackgroundStrength: 60,
  favicons: false,
  effects: true,
  bookmarksEnabled: true,
  compactBar: false,
  compactBarFloat: false,
  compactBarPinned: false,
  compactTable: true,
  tableStriped: false,
  mobileNavTabs: true,
  mobileNavPinned: false,
  mobileNavFloating: true,
  goToTopEnabled: true,
  goToTopProgress: 40,
  searchMode: 'exact',
  searchHighlight: 'off',
  searchSaveHistory: false,
  searchPreload: 'off',
  searchRibbon: 'list',
  searchDetailedList: true,
  searchShortPath: false,
  homeCards: defaultHomeState(homeCards).homepage,
  homeCardColumns: 'default',
  homeCardView: 'default'
}

describe('settings backup', () => {
  test('omits unchanged defaults from exports', () => {
    const backup = createSettingsBackup(new MemoryStorage())

    expect(backup).toEqual({
      format: SETTINGS_BACKUP_FORMAT,
      version: SETTINGS_BACKUP_VERSION,
      settings: {},
      bookmarks: []
    })
  })

  test('restores defaults for omitted settings when parsing an export', () => {
    const parsed = parseSettingsBackup(backupPayload())

    expect(parsed).toEqual({
      ok: true,
      backup: {
        format: SETTINGS_BACKUP_FORMAT,
        version: SETTINGS_BACKUP_VERSION,
        settings: DEFAULT_SETTINGS,
        bookmarks: []
      }
    })
  })

  test('round-trips settings, sliders, search, home cards, and bookmarks with the right storage encodings', () => {
    const source = new MemoryStorage()
    source.setItem('wotaku-theme-appearance', 'light')
    source.setItem('preference-accent-color', 'fubuki')
    source.setItem('preference-accent-bg', 'true')
    source.setItem('preference-accent-bg-strength', '73')
    source.setItem('preference-favicons', 'on')
    source.setItem('preference-effects-v2', 'off')
    source.setItem('preference-bookmarks', 'off')
    source.setItem('preference-compact-bar', 'on')
    source.setItem('preference-compact-bar-float', 'on')
    source.setItem('preference-compact-bar-pinned', 'on')
    source.setItem('preference-compact-table', 'off')
    source.setItem('preference-table-striped', 'on')
    source.setItem('preference-mobile-menu-tabs', 'false')
    source.setItem('preference-mobile-nav-pinned', 'true')
    source.setItem('preference-mobile-nav-floating', 'false')
    source.setItem('preference-mobile-go-to-top', 'off')
    source.setItem('preference-mobile-go-to-top-progress-v2', '67')
    source.setItem('wotaku:local-search-mode', JSON.stringify('fuzzy'))
    source.setItem('wotaku:local-search-result-highlight', JSON.stringify('solid'))
    source.setItem('wotaku:local-search-save-history', JSON.stringify(true))
    source.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('all'))
    source.setItem('wotaku:local-search-ribbon-style', JSON.stringify('tabs'))
    source.setItem('wotaku:local-search-detailed-list', JSON.stringify(false))
    source.setItem('wotaku:local-search-short-path', JSON.stringify(true))
    source.setItem(
      'wotaku-home-cards-v3',
      JSON.stringify({ homepage: ['tools', 'websites'] })
    )
    source.setItem(
      'wotaku-home-prefs-v1',
      JSON.stringify({ columnMode: 'max', viewMode: 'mini' })
    )
    source.setItem(
      'wotaku-bookmarks',
      JSON.stringify([{ title: 'Tools', path: '/tools', anchor: 'tools' }])
    )

    const exported = createSettingsBackup(source)
    expect(exported.settings).toMatchObject({
      appearance: 'light',
      accentColor: 'fubuki',
      accentBackground: true,
      accentBackgroundStrength: 73,
      favicons: true,
      effects: false,
      bookmarksEnabled: false,
      compactBar: true,
      compactBarFloat: true,
      compactBarPinned: true,
      compactTable: false,
      tableStriped: true,
      mobileNavTabs: false,
      mobileNavPinned: true,
      mobileNavFloating: false,
      goToTopEnabled: false,
      goToTopProgress: 67,
      searchMode: 'fuzzy',
      searchHighlight: 'solid',
      searchSaveHistory: true,
      searchPreload: 'all',
      searchRibbon: 'tabs',
      searchDetailedList: false,
      searchShortPath: true,
      homeCards: ['tools', 'websites'],
      homeCardColumns: 'max',
      homeCardView: 'mini'
    })
    expect(exported.bookmarks).toEqual([
      { title: 'Tools', path: '/tools', anchor: 'tools' }
    ])

    const parsed = parseSettingsBackup(JSON.stringify(exported))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.error)

    const target = new MemoryStorage()
    expect(applySettingsBackup(parsed.backup, target)).toEqual({ ok: true })
    expect(createSettingsBackup(target)).toEqual(exported)

    expect(target.getItem('preference-accent-bg')).toBe('true')
    expect(target.getItem('preference-accent-bg-strength')).toBe('73')
    expect(target.getItem('preference-compact-bar-float')).toBe('on')
    expect(target.getItem('preference-compact-bar-pinned')).toBe('on')
    expect(target.getItem('preference-compact-table')).toBe('off')
    expect(target.getItem('preference-table-striped')).toBe('on')
    expect(target.getItem('preference-mobile-nav-pinned')).toBe('true')
    expect(target.getItem('wotaku:local-search-mode')).toBe('"fuzzy"')
    expect(target.getItem('wotaku:local-search-save-history')).toBe('true')
    expect(target.getItem('wotaku:local-search-short-path')).toBe('true')
    expect(target.getItem('wotaku-home-cards-v3')).toBe(
      '{"homepage":["tools","websites"]}'
    )
    expect(target.getItem('wotaku-home-prefs-v1')).toBe(
      '{"columnMode":"max","viewMode":"mini"}'
    )
    expect(target.getItem('wotaku-bookmarks')).toBe(
      '[{"title":"Tools","path":"/tools","anchor":"tools"}]'
    )
  })

  test('fills omitted settings with defaults and keeps bookmarks untouched when absent', () => {
    const storage = new MemoryStorage()
    storage.setItem(
      'wotaku-bookmarks',
      JSON.stringify([{ title: 'Keep', path: '/keep', anchor: 'keep' }])
    )

    const parsed = parseSettingsBackup(
      JSON.stringify({
        ...ENVELOPE,
        settings: { appearance: 'dark', searchMode: 'url' }
      })
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.error)

    expect(parsed.backup.settings).toEqual({
      ...DEFAULT_SETTINGS,
      appearance: 'dark',
      searchMode: 'url'
    })
    expect(parsed.backup.bookmarks).toBeUndefined()

    expect(applySettingsBackup(parsed.backup, storage)).toEqual({ ok: true })
    expect(createSettingsBackup(storage).bookmarks).toEqual([
      { title: 'Keep', path: '/keep', anchor: 'keep' }
    ])
    expect(storage.getItem('wotaku-theme-appearance')).toBe('dark')
    expect(storage.getItem('compact-table')).toBeNull()
    expect(storage.getItem('preference-compact-table')).toBe('on')
    expect(storage.getItem('preference-table-striped')).toBe('off')
  })

  test('drops malformed and duplicate bookmark entries but keeps valid ones', () => {
    const parsed = parseSettingsBackup(
      backupPayload({
        settings: { appearance: 'dark' },
        bookmarks: [
          { title: 'Good', path: '/good', anchor: 'good' },
          { title: 1, path: '/bad', anchor: 'bad' },
          null,
          { title: 'Blank', path: ' ', anchor: 'blank' },
          { title: 'Duplicate', path: '/good', anchor: 'good' }
        ]
      })
    )

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.backup.bookmarks).toEqual([
      { title: 'Good', path: '/good', anchor: 'good' }
    ])
    expect(parsed.backup.settings.appearance).toBe('dark')

    const storage = new MemoryStorage()
    storage.setItem(
      'wotaku-bookmarks',
      JSON.stringify([{ title: 'Old', path: '/old', anchor: 'old' }])
    )
    expect(applySettingsBackup(parsed.backup, storage)).toEqual({ ok: true })
    expect(createSettingsBackup(storage).bookmarks).toEqual([
      { title: 'Good', path: '/good', anchor: 'good' }
    ])
    expect(storage.getItem('wotaku-theme-appearance')).toBe('dark')
  })

  test('an empty bookmarks list clears saved bookmarks', () => {
    const storage = new MemoryStorage()
    storage.setItem(
      'wotaku-bookmarks',
      JSON.stringify([{ title: 'Old', path: '/old', anchor: 'old' }])
    )

    const parsed = parseSettingsBackup(backupPayload({ bookmarks: [] }))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(applySettingsBackup(parsed.backup, storage)).toEqual({ ok: true })
    expect(storage.getItem('wotaku-bookmarks')).toBe('[]')
    expect(createSettingsBackup(storage).bookmarks).toEqual([])
  })

  test('filters unknown home card ids and normalizes slider values', () => {
    const parsed = parseSettingsBackup(
      backupPayload({
        settings: {
          homeCards: ['tools', 'missing', 'tools', 3],
          accentBackgroundStrength: 0,
          goToTopProgress: 150.4
        }
      })
    )

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.backup.settings.homeCards).toEqual(['tools'])
    expect(parsed.backup.settings.accentBackgroundStrength).toBe(1)
    expect(parsed.backup.settings.goToTopProgress).toBe(100)
  })

  test.each([
    ['not json', "Clipboard doesn't contain valid JSON."],
    [
      JSON.stringify({ format: 'other', version: 1, settings: {} }),
      "Clipboard doesn't contain a Wotaku settings backup."
    ],
    [
      JSON.stringify({ ...ENVELOPE, version: 2, settings: {} }),
      'This backup was made by a newer version of Wotaku.'
    ],
    [
      JSON.stringify({ ...ENVELOPE, version: 0, settings: {} }),
      "This backup version isn't supported."
    ],
    [
      JSON.stringify({ ...ENVELOPE, settings: null }),
      'This backup is missing its settings.'
    ],
    [
      backupPayload({ settings: { compactTable: 'yes' } }),
      'This backup has an invalid compact table value.'
    ],
    [
      backupPayload({ settings: { tableStriped: 'yes' } }),
      'This backup has an invalid alternating row colors value.'
    ],
    [
      backupPayload({ settings: { searchMode: 'bogus' } }),
      'This backup has an invalid search mode value.'
    ],
    [
      backupPayload({ settings: { accentBackgroundStrength: '60' } }),
      'This backup has an invalid accent background strength value.'
    ],
    [
      backupPayload({ settings: { accentColor: 'not-a-color' } }),
      'This backup has an invalid accent color value.'
    ],
    [backupPayload({ bookmarks: 'nope' }), 'This backup has an invalid bookmarks list.']
  ])('rejects invalid backups: %s', (text, error) => {
    expect(parseSettingsBackup(text)).toEqual({ ok: false, error })
  })

  test('does not write anything for rejected payloads', () => {
    const storage = new MemoryStorage()
    storage.setItem('preference-compact-table', 'on')
    const parsed = parseSettingsBackup(
      backupPayload({ settings: { appearance: 'dark', compactTable: 'nope' } })
    )
    expect(parsed.ok).toBe(false)
    expect(storage.getItem('preference-compact-table')).toBe('on')
    expect(storage.getItem('wotaku-theme-appearance')).toBeNull()
  })

  test('reports storage write failures', () => {
    const storage = new MemoryStorage()
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }

    const parsed = parseSettingsBackup(backupPayload())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(applySettingsBackup(parsed.backup, storage)).toEqual({
      ok: false,
      error:
        "Couldn't save the imported settings. Check browser storage permissions and try again."
    })
  })
})
