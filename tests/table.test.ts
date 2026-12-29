import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  createMarkdownCompiler,
  pagesRoot,
  type MarkdownCompiler
} from '../src/build/markdown/compiler'
import {
  collectPageLinks,
  writeUrlSearchIndex
} from '../src/build/vite/url-search-plugin'
import {
  buildCurrentUrl,
  buildPathUrl,
  parseAnchorList
} from '../src/theme/shared/url-state'
import { buildResultHref, getSearchResultHref } from '../src/theme/shared/search/utils'

let compiler: MarkdownCompiler

beforeAll(async () => {
  compiler = await createMarkdownCompiler()
})

afterAll(() => {
  compiler?.dispose()
})

const fixtureFile = path.join(pagesRoot, '__table-test-fixture.md')
const prefix = '---\nlastUpdated: false\n---\n\n'

interface ParsedModel {
  columns: string[]
  head: { cells: Record<string, unknown>[] }[]
  sections: {
    anchor?: string
    rows: { key?: string; cells: Record<string, unknown>[] }[]
  }[]
}

function parseDataTableModels(html: string): ParsedModel[] {
  const models = [...html.matchAll(/^<DataTable :model='([^']+)'>/gm)].map(
    (match) => JSON.parse(match[1]!) as ParsedModel
  )
  if (!models.length) throw new Error('Missing DataTable model')
  return models
}

describe('DataTable Markdown table model', () => {
  test('preserves alignment, rowspan, colspan, cell attrs and explicit row ids', async () => {
    const source = `${prefix}| Category | Name | Notes | Attr |
| :--- | :---: | ---: | --- |
| **Cat** | Alpha | One | X { .compact data-x="1" } |
| ^^ | Beta || Two |
| Gamma | Delta | Epsilon | Zeta |

| First | Second |
| --- | --- |
| Cat | Duplicate |
| :yes: | :no: |
`
    const result = await compiler.compile(source, fixtureFile)
    const models = parseDataTableModels(result.html)
    const model = models[0]!
    const nextModel = models[1]!

    expect(model.columns).toEqual(['left', 'center', 'right', 'left'])
    expect(model.head[0]!.cells).toMatchObject([
      { align: 'left' },
      { align: 'center' },
      { align: 'right' },
      { align: 'left' }
    ])

    const [base, hidden] = model.sections
    expect(base!.rows.map((row) => row.key)).toEqual(['cat', 'beta', 'gamma'])
    expect(nextModel.sections[0]!.rows.map((row) => row.key)).toEqual(['cat-2', 'row-2'])
    expect(base!.rows[0]!.cells[0]).toMatchObject({ rowspan: 2, align: 'left' })
    expect(base!.rows[0]!.cells[3]).toMatchObject({
      align: 'left',
      attrs: { class: 'compact', 'data-x': '1' }
    })
    expect(base!.rows[1]!.cells).toHaveLength(2)
    expect(base!.rows[1]!.cells[0]).toMatchObject({ colspan: 2, align: 'center' })
    expect(hidden).toBeUndefined()

    expect(result.html).toContain('data-tip="Yes / Available"')
    expect(result.html).toContain('"class":"compact"')
    expect(result.html).toContain('"data-x":"1"')
    expect(result.html).toContain('<template #')
    expect(result.html).not.toContain('<table')
  })

  test('supports explicit row ids, <more> sections and reset fallback numbering', async () => {
    const source = `${prefix}| Name | Value |
| --- | --- |
| Row A {#explicit-row} | One |

<more>

| Lower | Value |
| --- | --- |
| Row B | Two |

<more>

| Bottom | Value |
| --- | --- |
| Row C | Three |

| Name |
| --- |
| :yes: |
`
    const result = await compiler.compile(source, fixtureFile)
    const [model, nextModel] = parseDataTableModels(result.html)

    expect(model!.sections.map((section) => section.anchor)).toEqual([
      undefined,
      '0',
      '1'
    ])
    expect(
      model!.sections.flatMap((section) => section.rows.map((row) => row.key))
    ).toEqual(['explicit-row', 'row-b', 'row-c'])
    expect(nextModel!.sections[0]!.rows.map((row) => row.key)).toEqual(['row-1'])
    expect(result.pageData.tableMoreTargets).toEqual({
      '0': {},
      '1': {}
    })
    expect(result.pageData.tableTargets).toEqual({
      'explicit-row': { rowTitle: 'Row A' },
      'row-b': { moreAnchor: '0', rowTitle: 'Row B' },
      'row-c': { moreAnchor: '1', rowTitle: 'Row C' },
      'row-1': {}
    })
  })

  test('records table targets inside tabs, collapsibles and <more> sections', async () => {
    const source = `${prefix}::: tabs
== First Tab
<Collapsible title="Nested Box">
| Name | Value |
| --- | --- |
| Tab Row | One |

<more>

| Hidden Row | Two |
</Collapsible>
== Second Tab
| Other | Value |
| --- | --- |
| Other Row | Three |
:::
`
    const result = await compiler.compile(source, fixtureFile)

    expect(result.pageData.tableTargets).toEqual({
      'tab-row': {
        tabPath: ['first-tab'],
        tabLabels: ['First Tab'],
        collapsiblePath: ['nested-box'],
        collapsibleLabels: ['Nested Box'],
        rowTitle: 'Tab Row'
      },
      'hidden-row': {
        tabPath: ['first-tab'],
        tabLabels: ['First Tab'],
        collapsiblePath: ['nested-box'],
        collapsibleLabels: ['Nested Box'],
        moreAnchor: '0',
        rowTitle: 'Hidden Row'
      },
      'other-row': {
        tabPath: ['second-tab'],
        tabLabels: ['Second Tab'],
        rowTitle: 'Other Row'
      }
    })
    expect(result.pageData.tableMoreTargets).toEqual({
      '0': {
        tabPath: ['first-tab'],
        collapsiblePath: ['nested-box']
      }
    })
  })

  test('strips tooltip, mirror, emoji and Markdown markup from row keys', async () => {
    const source = `${prefix}| Websites | Mirror | Tags |
| --- | --- | --- |
| [ani.pm](https://anipm.pk/) ==m:anipm== ==anipm== | ==l:anipm== | :sync::ie: |
| [Anime Nexus](https://anime.nexus/) ==AnimeNexus== | | :s: |
| [NextDNS](https://nextdns.io/) :s: | | |
| :yes: | [Fallback Site](https://example.com/) | |
`
    const result = await compiler.compile(source, fixtureFile)
    const [model] = parseDataTableModels(result.html)

    expect(model!.sections[0]!.rows.map((row) => row.key)).toEqual([
      'ani-pm',
      'anime-nexus',
      'nextdns',
      'fallback-site'
    ])
    expect(result.pageData.tableTargets).toMatchObject({
      'ani-pm': { rowTitle: 'ani.pm' },
      'anime-nexus': { rowTitle: 'Anime Nexus' },
      nextdns: { rowTitle: 'NextDNS' },
      'fallback-site': { rowTitle: 'Fallback Site' }
    })
  })

  test('uses {h} header marker to target row keys and titles from one column', async () => {
    const source = `${prefix}| Category | Apps {h} |
| --- | --- |
| **Online** | [App A](https://a.example) |
| ^^ | [App B](https://b.example) |

<more>

| **Local** | [App C](https://c.example) |
| ^^ | [App D](https://d.example) |

| Category | Apps {h} |
| --- | --- |
| **Only Category** | ^^ |
`
    const result = await compiler.compile(source, fixtureFile)
    const [model, fallbackModel] = parseDataTableModels(result.html)

    expect(result.html).not.toContain('{h}')
    expect(model!.sections.map((section) => section.rows.map((row) => row.key))).toEqual([
      ['app-a', 'app-b'],
      ['app-c', 'app-d']
    ])
    expect(fallbackModel!.sections[0]!.rows.map((row) => row.key)).toEqual([
      'only-category'
    ])
    expect(result.pageData.tableTargets).toMatchObject({
      'app-a': { rowTitle: 'App A' },
      'app-b': { rowTitle: 'App B' },
      'app-c': { rowTitle: 'App C', moreAnchor: '0' },
      'app-d': { rowTitle: 'App D', moreAnchor: '0' },
      'only-category': { rowTitle: 'Only Category' }
    })

    const pageId = '/__table-target-search-fixture'
    collectPageLinks(source, '__table-target-search-fixture.md')

    const scratch = mkdtempSync(path.join(tmpdir(), 'wotaku-url-search-'))
    try {
      writeUrlSearchIndex(scratch)
      const links = JSON.parse(
        readFileSync(path.join(scratch, 'url-search-index.json'), 'utf8')
      ) as Array<Record<string, unknown>>
      const pageLinks = links.filter((link) => link.pageId === pageId)

      expect(pageLinks).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ href: 'https://a.example', row: 'app-a' }),
          expect.objectContaining({ href: 'https://b.example', row: 'app-b' }),
          expect.objectContaining({
            href: 'https://c.example',
            row: 'app-c',
            tables: ['0']
          }),
          expect.objectContaining({
            href: 'https://d.example',
            row: 'app-d',
            tables: ['0']
          })
        ])
      )
    } finally {
      rmSync(scratch, { recursive: true, force: true })
    }
  })

  test('uses {c} header marker to mark a table compact and strips the marker', async () => {
    const source = `${prefix}| Category | Apps {h} {c} |
| --- | --- |
| **Online** | [App A](https://a.example) |
| ^^ | [App B](https://b.example) |
`
    const result = await compiler.compile(source, fixtureFile)
    const [model] = parseDataTableModels(result.html)

    expect(model).toMatchObject({ compact: true })
    expect(result.html).not.toContain('{c}')
    expect(result.html).not.toContain('{h}')
    expect(result.html).toContain('<template #c1>Apps</template>')
    expect(result.html).toContain('"compact":true')
    expect(model!.sections[0]!.rows.map((row) => row.key)).toEqual(['app-a', 'app-b'])
  })

  test('row keys are unique page-wide and match links in the search scanner', async () => {
    const source = `${prefix}::: tabs
== First Tab
<Collapsible title="Nested Box">
| Name | Link |
| --- | --- |
| Tab Row | [Tab Site](https://tab.example) |

<more>

| Hidden Row | [Hidden Site](https://hidden.example) |
</Collapsible>
== Second Tab
| Other | Link |
| --- | --- |
| Other Row | [Other Site](https://other.example) |
:::

| Name | Link |
| --- | --- |
| Tab Row | [Duplicate Site](https://duplicate.example) |
`
    const result = await compiler.compile(source, fixtureFile)
    const pageId = '/__table-search-fixture'
    collectPageLinks(source, '__table-search-fixture.md')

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
            href: 'https://tab.example',
            row: 'tab-row',
            tabs: ['first-tab']
          }),
          expect.objectContaining({
            href: 'https://hidden.example',
            row: 'hidden-row',
            tables: ['0'],
            tabs: ['first-tab']
          }),
          expect.objectContaining({
            href: 'https://other.example',
            row: 'other-row',
            tabs: ['second-tab']
          }),
          expect.objectContaining({
            href: 'https://duplicate.example',
            row: 'tab-row-2'
          })
        ])
      )

      const rowKeys = pageLinks.map((link) => link.row).filter(Boolean)
      for (const key of rowKeys) {
        expect(result.pageData.tableTargets).toHaveProperty(String(key))
      }
      expect(result.pageData.tableTargets).toHaveProperty('tab-row-2')
    } finally {
      rmSync(scratch, { recursive: true, force: true })
    }
  })
})

describe('table URL state and search links', () => {
  test('parses, serializes and preserves t/c/m/tb state', () => {
    expect(parseAnchorList(' one, two ,,three ')).toEqual(['one', 'two', 'three'])
    expect(parseAnchorList(null)).toEqual([])
    expect(
      buildPathUrl('/websites', {
        tabs: ['first tab', 'nested/tab'],
        collapsibles: ['nested-box'],
        more: ['0', '1'],
        row: 'row key',
        hash: 'section'
      })
    ).toBe('/websites?t=first%20tab,nested%2Ftab&c=nested-box&m=0,1&tb=row%20key#section')

    const location = {
      pathname: '/websites',
      search: '?source=keep&t=old&c=box&m=2&tb=keep',
      hash: '#section'
    }
    expect(buildCurrentUrl({}, location)).toBe(
      '/websites?source=keep&t=old&c=box&m=2&tb=keep#section'
    )
    expect(
      buildCurrentUrl({ tabs: ['new-tab'], more: ['0'], row: null, hash: '' }, location)
    ).toBe('/websites?source=keep&t=new-tab&c=box&m=0')
    expect(
      buildCurrentUrl({ row: ' row key ' }, { pathname: '/p', search: '', hash: '' })
    ).toBe('/p?tb=row%20key')
    expect(
      buildCurrentUrl({ hash: 'new' }, { pathname: '/p', search: '', hash: '#old' })
    ).toBe('/p#new')
  })

  test('builds search deep links with row and table anchors', () => {
    expect(
      buildResultHref('/websites', ['first-tab'], 'tab-first-tab', ['0'], 'row key')
    ).toBe('/websites?t=first-tab&m=0&tb=row%20key')
    expect(
      buildResultHref('/websites', undefined, 'collapsible-nested-box', ['0'], 'row')
    ).toBe('/websites?c=nested-box&m=0&tb=row')
    expect(
      getSearchResultHref({
        id: '/websites#section-heading',
        title: 'Section',
        titles: ['Section'],
        tabs: ['first-tab'],
        tables: ['0'],
        row: 'row-key'
      } as never)
    ).toBe('/websites?t=first-tab&m=0&tb=row-key#section-heading')
  })
})
