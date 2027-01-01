import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  createMarkdownCompiler,
  pagesRoot,
  type MarkdownCompiler
} from '../src/build/markdown/compiler'
import { scanListItems } from '../src/build/markdown/list'
import {
  collectPageLinks,
  writeUrlSearchIndex
} from '../src/build/vite/url-search-plugin'
import { buildCurrentUrl, buildPathUrl } from '../src/theme/shared/url-state'
import { buildResultHref, getSearchResultHref } from '../src/theme/shared/search/utils'

let compiler: MarkdownCompiler

beforeAll(async () => {
  compiler = await createMarkdownCompiler()
})

afterAll(() => {
  compiler?.dispose()
})

const fixtureFile = path.join(pagesRoot, '__list-test-fixture.md')
const prefix = '---\nlastUpdated: false\n---\n\n'

const listSource = `${prefix}- One {#custom .x}
  continuation [Link](https://cont.example)
  - Nested child
    - Deeper
- Two

1. [Numbered](https://num.example)
2. \`code\` and :yes:
- [ ] Task item

::: tabs
== First Tab
<Collapsible title="Nested Box">
- [Inside](https://inside.example)
</Collapsible>
:::
`

describe('Markdown list item keys', () => {
  test('assigns page-local keys, parent keys, trailing attrs and context metadata', async () => {
    const result = await compiler.compile(listSource, fixtureFile)

    expect(result.html).toContain('<li data-list-key="custom">')
    expect(result.html).toContain(
      '<li data-list-key="nested-child" data-list-parent-key="custom">'
    )
    expect(result.html).toContain(
      '<li data-list-key="deeper" data-list-parent-key="nested-child">'
    )
    expect(result.html).not.toContain('{#custom')
    expect(result.html).not.toContain('.x')

    expect(result.pageData.listTargets).toEqual({
      custom: { listItemTitle: 'One' },
      'nested-child': { listItemTitle: 'Nested child', parentKey: 'custom' },
      deeper: { listItemTitle: 'Deeper', parentKey: 'nested-child' },
      two: { listItemTitle: 'Two' },
      numbered: { listItemTitle: 'Numbered' },
      'code-and': { listItemTitle: 'code and' },
      'task-item': { listItemTitle: 'Task item' },
      inside: {
        tabPath: ['first-tab'],
        tabLabels: ['First Tab'],
        collapsiblePath: ['nested-box'],
        collapsibleLabels: ['Nested Box'],
        listItemTitle: 'Inside'
      }
    })
  })

  test('excludes custom steps lists from list item keys and search mapping', async () => {
    const source = `${prefix}:::steps
1. First step [Step link](https://step.example)
2. Second step
:::

- First step [Normal link](https://normal.example)
`
    const result = await compiler.compile(source, fixtureFile)

    const stepsHtml = result.html.match(/<div class="steps">[\s\S]*?<\/div>/)?.[0] ?? ''
    expect(stepsHtml).toContain('<ol>')
    expect(stepsHtml).not.toContain('data-list-key')
    expect(result.html).toContain('<li data-list-key="first-step-normal-link">')
    expect(result.html.match(/data-list-key=/g)).toHaveLength(1)
    expect(result.pageData.listTargets).toEqual({
      'first-step-normal-link': {
        listItemTitle: 'First step Normal link'
      }
    })

    const mapping = scanListItems(source.split('\n'))
    expect(mapping.has(5)).toBe(false)
    expect(mapping.get(9)).toBe('first-step-normal-link')
  })

  test('search metadata maps links to the same rendered list keys', async () => {
    const result = await compiler.compile(listSource, fixtureFile)
    const pageId = '/__list-search-fixture'
    collectPageLinks(listSource, '__list-search-fixture.md')

    const scratch = mkdtempSync(path.join(tmpdir(), 'wotaku-url-search-'))
    try {
      writeUrlSearchIndex(scratch)
      const links = JSON.parse(
        readFileSync(path.join(scratch, 'url-search-index.json'), 'utf8')
      ) as Array<Record<string, unknown>>
      const pageLinks = links.filter((link) => link.pageId === pageId)

      expect(pageLinks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            href: 'https://cont.example',
            list: 'custom'
          }),
          expect.objectContaining({
            href: 'https://num.example',
            list: 'numbered'
          }),
          expect.objectContaining({
            href: 'https://inside.example',
            list: 'inside',
            tabs: ['first-tab']
          })
        ])
      )

      for (const link of pageLinks) {
        if (typeof link.list !== 'string' || !link.list) continue
        expect(result.pageData.listTargets).toHaveProperty(link.list)
      }
      expect(result.pageData.listTargets).toHaveProperty('inside')
    } finally {
      rmSync(scratch, { recursive: true, force: true })
    }
  })
})

describe('list URL state and search links', () => {
  test('serializes, parses and preserves ?li alongside table state', () => {
    expect(
      buildPathUrl('/websites', {
        tabs: ['donghua'],
        collapsibles: ['box'],
        more: ['0'],
        row: 'row key',
        list: 'list item',
        hash: 'section'
      })
    ).toBe('/websites?t=donghua&c=box&m=0&tb=row%20key&li=list%20item#section')

    const location = {
      pathname: '/websites',
      search: '?source=keep&t=old&c=box&m=2&tb=keep&li=keep-item',
      hash: '#section'
    }
    expect(buildCurrentUrl({}, location)).toBe(
      '/websites?source=keep&t=old&c=box&m=2&tb=keep&li=keep-item#section'
    )
    expect(buildCurrentUrl({ tabs: ['new-tab'], row: null, list: null }, location)).toBe(
      '/websites?source=keep&t=new-tab&c=box&m=2#section'
    )
    expect(
      buildCurrentUrl(
        { list: ' next item ' },
        { pathname: '/p', search: '?tb=row', hash: '' }
      )
    ).toBe('/p?tb=row&li=next%20item')
  })

  test('builds search deep links with list item keys', () => {
    expect(
      buildResultHref('/websites', ['donghua'], '', undefined, undefined, 'anime4i')
    ).toBe('/websites?t=donghua&li=anime4i')
    expect(
      buildResultHref('/websites', ['both-tab'], 'tab-both-tab', ['0'], 'row', 'item')
    ).toBe('/websites?t=both-tab&m=0&tb=row&li=item')
    expect(
      getSearchResultHref({
        id: '/websites#section-heading',
        title: 'Section',
        titles: ['Section'],
        tabs: ['first-tab'],
        list: 'list-key'
      } as never)
    ).toBe('/websites?t=first-tab&li=list-key#section-heading')
  })
})
