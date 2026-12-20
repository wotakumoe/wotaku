import { describe, expect, test } from 'vitest'
import { isActive } from '../src/shared/client'

describe('isActive', () => {
  test('matches page links with or without trailing slashes', () => {
    expect(isActive('guides/index.md', '/guides/')).toBe(true)
    expect(isActive('guides/index.md', '/guides')).toBe(true)
    expect(isActive('guides/index.md', '/guides/index.html')).toBe(true)
    expect(isActive('guides/manga.md', '/guides/manga/')).toBe(true)
    expect(isActive('guides/manga.md', '/guides/manga')).toBe(true)
  })

  test('matches the root index page', () => {
    expect(isActive('index.md', '/')).toBe(true)
  })

  test('ignores query strings when comparing paths', () => {
    expect(isActive('guides/manga.md', '/guides/manga?tab=1')).toBe(true)
    expect(isActive('guides/index.md', '/guides/?tab=1')).toBe(true)
  })

  test('does not match different pages', () => {
    expect(isActive('guides/manga.md', '/guides/anime')).toBe(false)
    expect(isActive('guides/manga.md', '/guides/manga/subpage')).toBe(false)
  })
})
