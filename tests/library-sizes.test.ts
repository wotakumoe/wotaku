import { describe, expect, test } from 'vitest'
import {
  createLibrarySizeMap,
  isLibrarySizes,
  lookupLibrarySize,
  normalizeLibrarySizeName
} from '../src/shared/library-sizes'

describe('library size lookup', () => {
  test('normalizes site names to lowercase alphanumerics', () => {
    expect(normalizeLibrarySizeName('ani.pm')).toBe('anipm')
    expect(normalizeLibrarySizeName('MKissa manga')).toBe('mkissamanga')
  })

  test('uses section priority and first matching entry', () => {
    const map = createLibrarySizeMap({
      raw: { 'Ani.PM': { size: '1k', updated: '2026-01-01' } },
      manga: { anipm: { size: '2k', updated: '2026-01-01' } },
      anime: {
        anipm: { size: '3k', updated: '2026-01-01' },
        MKissa: { size: '4.5k', updated: '2026-01-01' }
      },
      donghua: { MKissa: { size: '5k', updated: '2026-01-01' } }
    })

    expect(lookupLibrarySize(map, 'anipm')).toBe('1k')
    expect(lookupLibrarySize(map, 'mkissa')).toBe('4.5k')
    expect(lookupLibrarySize(map, 'missing')).toBe('')
    expect(lookupLibrarySize(null, 'anipm')).toBe('')
  })

  test('validates payload sections', () => {
    expect(isLibrarySizes({ anime: {}, manga: {} })).toBe(true)
    expect(isLibrarySizes({ anime: [] })).toBe(false)
    expect(isLibrarySizes('nope')).toBe(false)
  })
})
