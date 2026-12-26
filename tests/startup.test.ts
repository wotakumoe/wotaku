import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { type Browser, chromium } from 'playwright'
import { preview, type PreviewServer } from 'vite'
import { afterAll, beforeAll, expect, test } from 'vitest'

const root = resolve(import.meta.dirname, '..')
let browser: Browser
let server: PreviewServer
let origin: string
let outDir: string

beforeAll(async () => {
  const scratch = resolve(root, 'node_modules/.tests')
  mkdirSync(scratch, { recursive: true })
  outDir = mkdtempSync(resolve(scratch, 'startup-'))
  await promisify(execFile)(process.execPath, ['src/build/vite/build.ts'], {
    cwd: root,
    env: { ...process.env, CI: '1', WOTAKU_OUT_DIR: outDir },
    maxBuffer: 16 * 1024 * 1024
  })
  server = await preview({
    root,
    configFile: resolve(root, 'vite.config.ts'),
    build: { outDir },
    environments: { client: { build: { outDir } } },
    preview: { host: '127.0.0.1', port: 0 }
  })
  const address = server.httpServer.address()

  if (!address || typeof address === 'string') throw new Error('No preview port')

  origin = `http://127.0.0.1:${address.port}`
  browser = await chromium.launch()
})

afterAll(async () => {
  await browser?.close()

  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.httpServer.close((error) => (error ? reject(error) : resolve()))
    })
  }
  if (outDir) rmSync(outDir, { recursive: true, force: true })
})

test('production first paint always uses the island on mobile and hydrates working controls', async () => {
  for (const [width, style, colorScheme] of [
    [393, 'island', 'light'],
    [393, 'island', 'dark'],
    [320, 'island', 'light'],
    [393, 'classic', 'light'],
    [1280, 'island', 'light']
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      hasTouch: width < 768,
      isMobile: width < 768,
      colorScheme,
      reducedMotion: 'reduce'
    })
    await context.addInitScript(
      ({ style }) => {
        localStorage.setItem('preference-mobile-navigation', style)
        localStorage.setItem('preference-effects-v2', 'on')
      },
      { style }
    )
    let release!: () => void
    const hydration = new Promise<void>((resolve) => {
      release = resolve
    })

    try {
      await context.route('https://**', (route) => route.abort())
      await context.route('**/*', async (route) => {
        if (route.request().resourceType() === 'script') await hydration

        await route.continue()
      })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(origin + '/software', { waitUntil: 'commit' })
      const controls = page.getByRole('group', {
        name: 'Mobile site controls',
        includeHidden: true
      })
      await controls.waitFor({ state: 'attached' })
      await page.evaluate(() => document.fonts.ready)
      const island = width < 768
      expect(await controls.isVisible()).toBe(island)
      expect(await page.locator('.WotakuNav').isVisible()).toBe(!island)
      expect(await page.evaluate(() => innerWidth)).toBe(width)

      if (island) {
        expect(
          await page.getByRole('button', { name: 'Search', exact: true }).isVisible()
        ).toBe(true)
      }

      release()
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      expect(await controls.isVisible()).toBe(island)
      expect(await page.locator('.WotakuNav').isVisible()).toBe(!island)
      expect(
        await page.evaluate(() =>
          document.documentElement.classList.contains('effects-disabled')
        )
      ).toBe(true)

      if (island) {
        const bookmarks = controls.locator('.bookmarks-btn')
        await bookmarks.tap()
        const bookmarkPanel = page.getByRole('dialog', { name: 'Bookmarks', exact: true })
        await bookmarkPanel.waitFor()
        expect(
          await bookmarkPanel.evaluate((el) => el.contains(document.activeElement))
        ).toBe(true)
        await bookmarks.evaluate((el) => el.focus())
        expect(await bookmarks.evaluate((el) => el === document.activeElement)).toBe(
          false
        )
        await page.keyboard.press('Escape')
        await bookmarkPanel.waitFor({ state: 'hidden' })
        expect(await bookmarks.evaluate((el) => el === document.activeElement)).toBe(true)
        await controls.getByRole('button', { name: 'Navigation', exact: true }).tap()
        await page.getByRole('dialog', { name: 'Navigation', exact: true }).waitFor()
        await page.keyboard.press('Escape')
        await page
          .getByRole('dialog', { name: 'Navigation', exact: true })
          .waitFor({ state: 'hidden' })
        expect(
          await controls
            .getByRole('button', { name: 'Settings', exact: true })
            .isVisible()
        ).toBe(true)
        await controls.getByRole('button', { name: 'Search', exact: true }).tap()
        await page.getByRole('searchbox').waitFor()
        await page.getByRole('dialog', { name: 'Search', exact: true }).waitFor()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
          width
        )
      }

      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('effects-disabled')
      )
      expect(
        await page.evaluate(() => localStorage.getItem('preference-effects-v2'))
      ).toBe('on')

      expect(errors).toEqual([])
    } finally {
      release()
      await context.close()
    }
  }
})

test('prerendered mobile island honors the floating navbar preference before hydration', async () => {
  for (const floating of [true, false]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce'
    })
    let release!: () => void
    const hydration = new Promise<void>((resolve) => {
      release = resolve
    })

    try {
      await context.addInitScript((value) => {
        localStorage.setItem('preference-mobile-nav-floating', value)
      }, String(floating))
      await context.route('https://**', (route) => route.abort())
      await context.route('**/*', async (route) => {
        if (route.request().resourceType() === 'script') await hydration

        await route.continue()
      })
      const page = await context.newPage()
      await page.goto(origin + '/software', { waitUntil: 'commit' })
      const controls = page.getByRole('group', {
        name: 'Mobile site controls',
        includeHidden: true
      })
      await controls.waitFor({ state: 'attached' })
      const hasBarClass = () =>
        page.evaluate(() => document.documentElement.classList.contains('mobile-nav-bar'))

      // Before hydration, the prerendered island must already match the pref.
      expect(await hasBarClass()).toBe(!floating)
      const before = (await controls.boundingBox())!

      if (floating) {
        expect(before.x).toBeGreaterThan(0)
        expect(before.width).toBeLessThan(390)
      } else {
        expect(before.x).toBe(0)
        expect(Math.round(before.width)).toBe(390)
      }

      // The settings gear is present in the prerendered island instead of
      // popping in once hydration removes the pending class.
      const gear = page.locator('.nav-settings-mobile')
      expect(await gear.isVisible()).toBe(true)
      const gearBox = (await gear.boundingBox())!
      expect(gearBox.y).toBeGreaterThanOrEqual(before.y)
      expect(gearBox.y + gearBox.height).toBeLessThanOrEqual(before.y + before.height + 1)
      expect(Math.round(gearBox.width)).toBe(40)
      expect(Math.round(gearBox.height)).toBe(40)

      // The prerendered controls must already have their final spacing.
      const controlSelectors = [
        '.mobile-island-logo',
        '.nav-action--search',
        '.nav-action--bookmarks',
        '.nav-action--settings',
        '.mobile-island-navigation'
      ]
      const controlBoxes = () =>
        Promise.all(
          controlSelectors.map((selector) => page.locator(selector).first().boundingBox())
        )
      const beforeControls = await controlBoxes()

      release()
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      expect(await hasBarClass()).toBe(!floating)
      const after = (await controls.boundingBox())!
      expect(Math.round(after.x)).toBe(Math.round(before.x))
      expect(Math.round(after.width)).toBe(Math.round(before.width))
      expect(await gear.isVisible()).toBe(true)
      const afterControls = await controlBoxes()
      for (const [index, beforeControl] of beforeControls.entries()) {
        expect(Math.round(afterControls[index]!.x)).toBe(Math.round(beforeControl!.x))
        expect(Math.round(afterControls[index]!.width)).toBe(
          Math.round(beforeControl!.width)
        )
      }
    } finally {
      release()
      await context.close()
    }
  }
})

test('disabling bookmarks hides the navbar button and section bookmark option', async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 852 },
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    await context.addInitScript(() => {
      if (localStorage.getItem('preference-bookmarks') === null) {
        localStorage.setItem('preference-bookmarks', 'off')
      }
    })
    const page = await context.newPage()
    const ready = () =>
      page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
    const bookmarksButton = page.getByRole('button', { name: 'Bookmarks', exact: true })
    const sectionTrigger = page.getByRole('button', {
      name: 'Section actions for General',
      exact: true
    })
    const menu = page.getByRole('menu')
    const bookmarkOption = page.getByRole('menuitemcheckbox', {
      name: 'Bookmark General',
      exact: true
    })
    const outline = page.getByRole('navigation', { name: 'On this page', exact: true })

    await page.goto(origin + '/guides/tech/adblock')
    await ready()
    expect(await bookmarksButton.isVisible()).toBe(false)
    expect(await page.locator('.toc-bookmark-btn').count()).toBe(0)
    expect(await outline.locator('button').count()).toBe(0)
    await sectionTrigger.click()
    await menu.waitFor()
    expect(await bookmarkOption.count()).toBe(0)
    expect(await menu.getByRole('menuitem', { name: 'Share General' }).isVisible()).toBe(
      true
    )
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })

    // Re-enabling restores the navbar button and bookmark option.
    await page.evaluate(() => localStorage.setItem('preference-bookmarks', 'on'))
    await page.reload()
    await ready()
    expect(await bookmarksButton.isVisible()).toBe(true)
    expect(await page.locator('.toc-bookmark-btn').count()).toBe(0)
    expect(await outline.locator('button').count()).toBe(0)

    await sectionTrigger.click()
    await menu.waitFor()
    await bookmarkOption.waitFor()
    expect(await bookmarkOption.getAttribute('aria-checked')).toBe('false')
    await bookmarkOption.click()
    await menu.waitFor({ state: 'hidden' })
    expect(
      JSON.parse((await page.evaluate(() => localStorage.getItem('wotaku-bookmarks')))!)
    ).toEqual([{ title: 'General', anchor: 'general', path: '/guides/tech/adblock' }])

    // Bookmark persists after reload.
    await page.reload()
    await ready()
    await bookmarksButton.click()
    const bookmarksPanel = page.getByRole('dialog', { name: 'Bookmarks', exact: true })
    await bookmarksPanel.getByRole('link', { name: 'General', exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await bookmarksPanel.waitFor({ state: 'hidden' })

    await sectionTrigger.click()
    await menu.waitFor()
    expect(await bookmarkOption.getAttribute('aria-checked')).toBe('true')
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })

    // Runtime off removes the option without reload.
    await page.evaluate(() => {
      localStorage.setItem('preference-bookmarks', 'off')
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'preference-bookmarks',
          newValue: 'off',
          storageArea: localStorage
        })
      )
    })
    await expect.poll(() => bookmarksButton.isVisible()).toBe(false)
    await sectionTrigger.click()
    await menu.waitFor()
    expect(await bookmarkOption.count()).toBe(0)
    expect(await page.locator('.toc-bookmark-btn').count()).toBe(0)
  } finally {
    await context.close()
  }
})

test('OpenSearch URLs open local search and follow browser history', async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })

  try {
    await context.route('https://**', (route) => route.abort())
    await context.addInitScript(() => {
      sessionStorage.setItem('wotaku:local-search-filter', 'saved query')
    })
    const page = await context.newPage()
    const initialUrl = `${origin}/?q=%4BOReader`
    await page.goto(initialUrl)

    const discovery = page.locator(
      'head link[rel="search"][type="application/opensearchdescription+xml"]'
    )
    const href = await discovery.getAttribute('href')
    expect(href).toBe('/opensearch.xml')
    const descriptor = await page.request.get(`${origin}${href}`)
    expect(descriptor.ok()).toBe(true)
    expect(await descriptor.text()).toContain(
      'template="https://wotaku.wiki/?q={searchTerms}"'
    )

    const search = page.getByRole('searchbox')
    await search.waitFor()
    expect(await search.inputValue()).toBe('KOReader')
    await page.locator('#localsearch-item-1').waitFor()

    await search.fill('typed query')
    expect(page.url()).toBe(initialUrl)

    const nextPath = '/?q=anime+%26+manga&source=browser'
    await page.evaluate((href) => {
      const link = document.createElement('a')
      link.href = href
      document.body.append(link)
      link.click()
      link.remove()
    }, nextPath)
    await expect.poll(() => search.inputValue()).toBe('anime & manga')
    expect(page.url()).toBe(origin + nextPath)

    await page.goBack()
    await expect.poll(() => search.inputValue()).toBe('KOReader')
    await page.goForward()
    await expect.poll(() => search.inputValue()).toBe('anime & manga')

    await page.goto(`${origin}/?q=+&source=browser`)
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    expect(await search.isVisible()).toBe(false)
    const trigger = page.getByRole('button', { name: 'Search', exact: true })
    await trigger.click()
    await search.waitFor()
    expect(await search.inputValue()).toBe('saved query')
    const dialog = page.getByRole('dialog', { name: 'Search', exact: true })
    const settings = dialog.getByRole('button', { name: 'Search settings' })
    await settings.click()
    expect(await settings.getAttribute('aria-expanded')).toBe('true')
    await page.keyboard.press('Escape')
    expect(await settings.getAttribute('aria-expanded')).toBe('false')
    for (let step = 0; step < 10; step++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(
        true
      )
    }
    await page.keyboard.press('Escape')
    await expect
      .poll(() => trigger.evaluate((el) => el === document.activeElement))
      .toBe(true)
    const siteSettings = page.getByRole('button', { name: 'Settings', exact: true })
    await siteSettings.click()
    const settingsMenu = page.locator('.settings-menu-flyout')
    await settingsMenu.getByRole('tab', { name: 'Others', exact: true }).click()
    await settingsMenu.getByRole('button', { name: 'About Effects', exact: true }).click()
    await page.keyboard.press('Escape')
    expect(await siteSettings.getAttribute('aria-expanded')).toBe('true')
    await page.keyboard.press('Escape')
    expect(await siteSettings.getAttribute('aria-expanded')).toBe('false')
    expect(await siteSettings.evaluate((el) => el === document.activeElement)).toBe(true)
  } finally {
    await context.close()
  }
})

test('documentation tabs, disclosures, wide tables and outlines work with a keyboard', async () => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      hasTouch: width < 768,
      isMobile: width < 768,
      reducedMotion: 'reduce'
    })
    try {
      await context.route('https://**', (route) => route.abort())
      await context.addInitScript((tabbed) => {
        localStorage.setItem('preference-mobile-menu-tabs', String(tabbed))
      }, width === 320)
      const page = await context.newPage()
      await page.goto(origin + '/guides/tech/adblock')
      const extension = page.getByRole('tab', { name: 'Extension', exact: true })
      const selfHosted = page.getByRole('tab', { name: 'Self-Hosted DNS', exact: true })
      await extension.focus()
      await page.keyboard.press('End')
      await expect.poll(() => selfHosted.getAttribute('aria-selected')).toBe('true')
      await expect
        .poll(() => new URL(page.url()).searchParams.get('t'))
        .toBe('self-hosted-dns')
      expect(await selfHosted.evaluate((el) => el === document.activeElement)).toBe(true)
      expect(
        await page.getByRole('link', { name: 'Pi-hole', exact: true }).isVisible()
      ).toBe(true)
      await page.keyboard.press('Home')
      await expect.poll(() => extension.getAttribute('aria-selected')).toBe('true')
      await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('extension')
      await page.keyboard.press('ArrowLeft')
      await expect.poll(() => selfHosted.getAttribute('aria-selected')).toBe('true')
      await expect
        .poll(() => new URL(page.url()).searchParams.get('t'))
        .toBe('self-hosted-dns')
      await page.reload()
      await expect.poll(() => selfHosted.getAttribute('aria-selected')).toBe('true')

      await page.getByRole('tab', { name: 'Cloud DNS', exact: true }).click()
      const details = page.locator('details').filter({ hasText: 'Extra DNS info' })
      const dns = details.getByRole('link', { name: 'DNS.SB', exact: true })
      expect(await dns.isVisible()).toBe(false)
      await details.locator('summary').focus()
      await page.keyboard.press('Enter')
      expect(await dns.isVisible()).toBe(true)
      await page.keyboard.press('Space')
      expect(await dns.isVisible()).toBe(false)

      if (width < 768) {
        const table = page.getByRole('region', { name: 'Scrollable table' }).first()
        await table.focus()
        const before = await table.evaluate((el) => el.scrollLeft)
        await page.keyboard.press('ArrowRight')
        await expect
          .poll(() => table.evaluate((el) => el.scrollLeft))
          .toBeGreaterThan(before)
        await page.getByRole('button', { name: 'Navigation', exact: true }).click()
        if (width === 320) {
          await page.getByRole('tab', { name: 'On this page', exact: true }).click()
        }
      } else if (width < 1280) {
        await page.getByRole('button', { name: 'On this page', exact: true }).click()
      }

      const outline =
        width < 768
          ? page.getByRole('dialog', { name: 'Navigation', exact: true })
          : page.getByRole('navigation', { name: 'On this page', exact: true })
      expect(await outline.getByRole('button', { name: /Bookmark/ }).count()).toBe(0)
      expect(await page.locator('.toc-bookmark-btn').count()).toBe(0)
      if (width >= 768 && width < 1280) {
        const trigger = page.getByRole('button', { name: 'On this page', exact: true })
        await page.keyboard.press('Escape')
        expect(await trigger.evaluate((el) => el === document.activeElement)).toBe(true)
        await trigger.click()
        await outline.getByRole('link', { name: 'VPN', exact: true }).click()
        await page.waitForURL('**#vpn')
        await expect
          .poll(() =>
            page.locator('#vpn').evaluate((el) => el === document.activeElement)
          )
          .toBe(true)
        expect(await trigger.getAttribute('aria-expanded')).toBe('false')
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      if (width === 320) {
        await page.goto(origin + '/websites')
        await page.getByRole('link', { name: 'ani.pm', exact: true }).waitFor()
        await page.getByRole('region', { name: 'Scrollable table' }).first().waitFor()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
          width
        )
      }
    } finally {
      await context.close()
    }
  }
})

test('homepage customization contains focus and persists drag-based card ordering', async () => {
  for (const width of [320, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      hasTouch: width < 768,
      isMobile: width < 768,
      reducedMotion: 'reduce'
    })
    try {
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin)
      const customize = page.getByRole('button', { name: 'Customize cards' })
      await customize.click()
      const dialog = page.getByRole('dialog', { name: 'Customize cards' })
      await dialog.waitFor()
      if (width < 768) {
        await page.locator('.mobile-sheet-card').waitFor()
        expect(await dialog.locator('.panel-head').count()).toBe(0)
      } else {
        expect(await dialog.evaluate((el) => el.tagName)).toBe('DIALOG')
      }
      for (let step = 0; step < 12; step++) {
        await page.keyboard.press('Tab')
        expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(
          true
        )
      }
      const handle = dialog.locator('.card-row[data-card-id="websites"] .row-handle')
      const target = dialog.locator('.card-row[data-card-id="software"]')
      const handleBox = (await handle.boundingBox())!
      const targetBox = (await target.boundingBox())!
      const handlePoint = {
        clientX: handleBox.x + handleBox.width / 2,
        clientY: handleBox.y + handleBox.height / 2
      }
      const targetPoint = {
        clientX: targetBox.x + targetBox.width / 2,
        clientY: targetBox.y + targetBox.height / 2
      }
      await handle.dispatchEvent('pointerdown', {
        pointerId: 1,
        button: 0,
        buttons: 1,
        ...handlePoint
      })
      await handle.dispatchEvent('pointermove', {
        pointerId: 1,
        button: 0,
        buttons: 1,
        ...targetPoint
      })
      await handle.dispatchEvent('pointerup', {
        pointerId: 1,
        button: 0,
        ...targetPoint
      })
      await page.keyboard.press('Escape')
      expect(await customize.evaluate((el) => el === document.activeElement)).toBe(true)
      const titles = page.locator('.home-features .item:visible .card h2')
      expect((await titles.allTextContents()).slice(0, 3)).toEqual([
        'Software',
        'Websites',
        'Misc-sites'
      ])
      await page.reload()
      await page.locator('.home-features.is-mounted').waitFor()
      expect((await titles.allTextContents()).slice(0, 3)).toEqual([
        'Software',
        'Websites',
        'Misc-sites'
      ])
      await customize.click()
      const findCards = page.getByRole('searchbox', { name: 'Find cards' })
      await findCards.fill('  kOrEaN  ')
      expect(await dialog.locator('.row-name').allTextContents()).toEqual(['Korean'])
      await page.getByRole('button', { name: 'Add Korean to homepage' }).click()
      await findCards.fill('no-such-card')
      expect(await dialog.getByText('No cards match “no-such-card”.').isVisible()).toBe(
        true
      )
      await dialog.getByRole('button', { name: 'Clear search', exact: true }).click()
      expect(await findCards.inputValue()).toBe('')
      await page.keyboard.press('Escape')
      await page.reload()
      await page.locator('.home-features.is-mounted').waitFor()
      expect((await titles.allTextContents()).at(-1)).toBe('Korean')
    } finally {
      await context.close()
    }
  }
})

test('prerendered homepage cards honor default and customized state before hydration', async () => {
  const scenarios = [
    {
      name: 'default',
      storage: {} as Record<string, string>,
      titles: [
        'Websites',
        'Software',
        'Misc-sites',
        'NSFW',
        'Extensions',
        'Non-English',
        'Guides',
        'Glossary'
      ],
      grid: 'grid-4',
      custom: false,
      mini: false
    },
    {
      name: 'customized',
      storage: {
        'wotaku-home-cards-v3': JSON.stringify({
          homepage: ['software', 'websites', 'korean']
        }),
        'wotaku-home-prefs-v1': JSON.stringify({
          columnMode: 'max',
          viewMode: 'mini'
        })
      },
      titles: ['Software', 'Websites', 'Korean'],
      grid: 'grid-max',
      custom: true,
      mini: true
    }
  ]

  for (const scenario of scenarios) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 852 },
      reducedMotion: 'reduce'
    })
    let release!: () => void
    const hydration = new Promise<void>((resolve) => {
      release = resolve
    })

    try {
      await context.addInitScript((storage) => {
        for (const [key, value] of storage) localStorage.setItem(key, value)
      }, Object.entries(scenario.storage))
      await context.route('https://**', (route) => route.abort())
      await context.route('**/*', async (route) => {
        if (route.request().resourceType() === 'script') await hydration

        await route.continue()
      })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (/hydration.*mismatch/i.test(message.text())) errors.push(message.text())
      })

      await page.goto(origin, { waitUntil: 'commit' })
      await expect.poll(() => page.locator('.home-features .item').count()).toBe(86)
      expect(await page.locator('.home-features .item a.card').count()).toBe(86)

      const visible = page.locator('.home-features .item:visible')

      await expect.poll(() => visible.count()).toBe(scenario.titles.length)
      const visualTitles = () =>
        visible.evaluateAll((items) =>
          items
            .map((item) => {
              const rect = item.getBoundingClientRect()
              return {
                title: item.querySelector('.title')?.textContent?.trim(),
                top: Math.round(rect.top),
                left: Math.round(rect.left)
              }
            })
            .sort((a, b) => a.top - b.top || a.left - b.left)
            .map((item) => item.title)
        )

      // Stored state applies before module scripts hydrate.
      expect(await visualTitles()).toEqual(scenario.titles)
      expect(
        await page
          .locator('.home-features .container')
          .evaluate((el) => getComputedStyle(el).opacity)
      ).toBe('1')
      expect(await page.evaluate(() => document.documentElement.dataset.homeGrid)).toBe(
        scenario.grid
      )
      expect(
        await page.evaluate(() =>
          document.documentElement.classList.contains('home-cards-custom')
        )
      ).toBe(scenario.custom)
      expect(
        await page.evaluate(() =>
          document.documentElement.classList.contains('home-view-mini')
        )
      ).toBe(scenario.mini)
      expect(await page.locator('#wotaku-home-cards-style').count()).toBe(
        scenario.custom ? 1 : 0
      )
      expect(
        await page
          .locator('.item[data-card-id="software"] .box')
          .evaluate((el) => getComputedStyle(el).flexDirection)
      ).toBe(scenario.mini ? 'row' : 'column')
      expect(
        await page
          .locator('.item[data-card-id="software"] .details')
          .evaluate((el) => getComputedStyle(el).display)
      ).toBe(scenario.mini ? 'none' : 'block')

      if (scenario.custom) {
        expect(await page.locator('.item[data-card-id="misc"]').isVisible()).toBe(false)
        expect(await page.locator('.item[data-card-id="korean"]').isVisible()).toBe(true)
      } else {
        expect(await page.locator('.item[data-card-id="korean"]').isVisible()).toBe(false)
      }

      const columnRatio = await page.evaluate(() => {
        const items = document.querySelector('.home-features .items')!
        const item = items.querySelector('.item')!
        return item.getBoundingClientRect().width / items.getBoundingClientRect().width
      })
      expect(columnRatio).toBeCloseTo(0.25, 1)

      const loadedCustomizer = async () =>
        page.evaluate(() =>
          performance
            .getEntriesByType('resource')
            .some((entry) => entry.name.includes('HomeCardsCustomizer'))
        )
      expect(await loadedCustomizer()).toBe(false)

      release()
      await page.locator('.home-features.is-mounted').waitFor()
      expect(await visualTitles()).toEqual(scenario.titles)
      expect(await page.evaluate(() => document.documentElement.dataset.homeGrid)).toBe(
        scenario.grid
      )
      expect(errors).toEqual([])

      await page.getByRole('button', { name: 'Customize cards' }).click()
      await page.getByRole('dialog', { name: 'Customize cards' }).waitFor()
      expect(await loadedCustomizer()).toBe(true)
      await page.keyboard.press('Escape')
    } finally {
      release()
      await context.close()
    }
  }
})

test('PWA updates offer a reload to stale tabs, skip current ones, and offline recovery keeps the route', async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const workerPath = resolve(outDir, 'sw.js')
  const documentPath = resolve(outDir, 'software.html')
  const worker = readFileSync(workerPath, 'utf8')
  const renderedDocument = readFileSync(documentPath, 'utf8')
  const buildMeta = /<meta name="wotaku-build" content="[^"]+" ?\/?>/
  expect(worker).not.toContain('__WOTAKU_BUILD__')
  expect(worker).not.toContain('__WOTAKU_BUILD_TS__')
  expect(worker).not.toContain('__WOTAKU_COMMIT__')
  expect(worker).not.toContain('__WOTAKU_OFFLINE_ASSETS__')
  expect(renderedDocument).toMatch(buildMeta)
  const pages = await Promise.all([context.newPage(), context.newPage()])
  const errors: string[] = []
  const navigations = [0, 0]
  const deploy = (release: number) => {
    writeFileSync(
      documentPath,
      renderedDocument
        .replace('</head>', `<meta name="test-release" content="${release}"></head>`)
        .replace(buildMeta, `<meta name="wotaku-build" content="release-${release}" />`)
    )
    writeFileSync(
      workerPath,
      worker
        .replace(/const BUILD = '[^']*'/, `const BUILD = 'release-${release}'`)
        .replace(
          /const BUILD_TS = \d+/,
          `const BUILD_TS = ${Math.floor(Date.now() / 1000) - release * 300}`
        )
        .replace(/const COMMIT = '[^']*'/, `const COMMIT = 'commit-${release}'`)
    )
  }

  try {
    await context.addInitScript(() => {
      localStorage.setItem('preference-effects-v2', 'off')
    })
    for (const [index, page] of pages.entries()) {
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (/hydration.*mismatch/i.test(message.text())) errors.push(message.text())
      })
      page.on('domcontentloaded', () => {
        navigations[index]++
      })
      await page.goto(`${origin}/software?source=pwa#software`)
      await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    }
    expect(navigations).toEqual([1, 1])

    const manifestHref = await pages[0]
      .locator('head link[rel="manifest"]')
      .getAttribute('href')
    const manifest = await (await pages[0].request.get(origin + manifestHref)).json()
    expect(manifest).toMatchObject({
      id: '/',
      scope: '/',
      start_url: '/',
      display: 'standalone'
    })
    for (const icon of manifest.icons) {
      const response = await pages[0].request.get(origin + icon.src)
      expect(response.ok()).toBe(true)
      expect(response.headers()['content-type']).toContain('image/png')
    }

    // Simulate a content-only deployment.
    deploy(1)
    await pages[0].bringToFront()
    await pages[0].evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    for (const page of pages) await page.locator('.update-toast').waitFor()
    const age = pages[0].locator('.update-toast-commit')
    await age.waitFor()
    expect(await age.innerText()).toMatch(/^.+ ago$/)
    expect(await age.getAttribute('href')).toBe(
      'https://github.com/wotakumoe/Wotaku/commit/commit-1'
    )
    expect(await pages[0].locator('.update-toast-description').innerText()).toMatch(
      /^Wotaku has been updated .+ ago\. Refresh to get it\.$/
    )
    expect(navigations).toEqual([1, 1])

    // "Refresh" applies the update; "Not now" keeps the old document.
    await pages[0].getByRole('button', { name: 'Refresh' }).click()
    await pages[0].waitForFunction(
      () =>
        document.querySelector('meta[name="test-release"]')?.getAttribute('content') ===
        '1'
    )
    await pages[0].waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    expect(pages[0].url()).toBe(`${origin}/software?source=pwa#software`)
    expect(await pages[0].title()).toBe('Software • Wotaku.wiki by Duck')
    expect(await pages[0].locator('main').innerText()).toContain('Anime')
    expect(
      await pages[0].evaluate(() => localStorage.getItem('preference-effects-v2'))
    ).toBe('off')

    await pages[1].getByRole('button', { name: 'Not now' }).click()
    expect(await pages[1].locator('.update-toast').isVisible()).toBe(false)
    await pages[1].waitForTimeout(250)
    expect(navigations).toEqual([2, 1])
    expect(
      await pages[1].evaluate(
        () =>
          document.querySelector('meta[name="test-release"]')?.getAttribute('content') ??
          null
      )
    ).toBeNull()

    // A fresh visit already has the new release.
    deploy(2)
    const fresh = await context.newPage()
    let freshNavigations = 0
    fresh.on('domcontentloaded', () => {
      freshNavigations++
    })
    await fresh.goto(`${origin}/software`)
    await pages[1].bringToFront()
    await pages[1].evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await fresh.waitForFunction(
      () =>
        new Promise<boolean>((resolve) => {
          const controller = navigator.serviceWorker.controller
          if (!controller) return resolve(false)

          const channel = new MessageChannel()
          channel.port1.onmessage = (event) => resolve(event.data?.build === 'release-2')
          controller.postMessage({ type: 'wotaku:build' }, [channel.port2])
        })
    )
    await fresh.waitForTimeout(250)
    expect(freshNavigations).toBe(1)
    expect(await fresh.locator('.update-toast').isVisible()).toBe(false)
    await fresh.close()

    // A newer release asks again after dismissal.
    await pages[1].locator('.update-toast').waitFor()
    await pages[0].locator('.update-toast').waitFor()
    await pages[0].getByRole('button', { name: 'Refresh' }).click()
    await pages[1].getByRole('button', { name: 'Refresh' }).click()
    for (const page of pages) {
      await page.waitForFunction(
        () =>
          document.querySelector('meta[name="test-release"]')?.getAttribute('content') ===
          '2'
      )
    }
    expect(navigations).toEqual([3, 2])

    const cached = await pages[0].evaluate(async () => {
      const names = (await caches.keys()).filter((name) =>
        name.startsWith('wotaku-offline-')
      )
      const cache = await caches.open(names[0])
      return {
        count: names.length,
        paths: (await cache.keys()).map((request) => new URL(request.url).pathname)
      }
    })
    expect(cached.count).toBe(1)
    expect(cached.paths.filter((path) => path.endsWith('.html'))).toEqual([
      '/offline.html'
    ])
    expect(cached.paths).toContain('/asset/offline.gif')
    expect(cached.paths.some((path) => path.endsWith('.css'))).toBe(true)
    expect(cached.paths.some((path) => path.endsWith('.js'))).toBe(true)
    expect(cached.paths).not.toContain('/hashmap.json')

    await context.setOffline(true)
    const offline = await pages[0].reload()
    expect(offline?.status()).toBe(503)
    expect(await pages[0].locator('h1').innerText()).toBe("You're offline")
    expect(pages[0].url()).toBe(`${origin}/software?source=pwa#software`)
    await expect
      .poll(() =>
        pages[0]
          .locator('.offline-art')
          .evaluate((el: HTMLImageElement) => el.naturalWidth)
      )
      .toBeGreaterThan(0)
    await context.setOffline(false)
    await pages[0].getByRole('button', { name: 'Try again' }).click()
    await expect.poll(() => pages[0].title()).toBe('Software • Wotaku.wiki by Duck')
    await pages[0].getByRole('button', { name: 'Search', exact: true }).click()
    await pages[0].getByRole('searchbox').waitFor()
    const missing = await pages[1].goto(origin + '/missing-pwa-page')
    expect(missing?.status()).toBe(404)
    expect(await pages[1].title()).not.toBe("You're offline • Wotaku")
    expect(errors).toEqual([])
  } finally {
    writeFileSync(workerPath, worker)
    writeFileSync(documentPath, renderedDocument)
    await context.close()
  }
})

test('ordinary website works when service workers are unavailable', async () => {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  try {
    const page = await context.newPage()
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(origin + '/software')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await page.getByRole('searchbox').waitFor()
    expect(await page.title()).toBe('Software • Wotaku.wiki by Duck')
    expect(await page.locator('main').innerText()).toContain('Anime')
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})

test('extension directory stays wide and missing pages autoplay the original artwork', async () => {
  const context = await browser.newContext({
    viewport: { width: 2048, height: 1062 },
    serviceWorkers: 'block'
  })
  try {
    const page = await context.newPage()
    await context.route('https://**', (route) => route.abort())
    await page.goto(origin + '/ext/')
    const directory = page.locator('.wotaku-doc')
    expect(
      await directory.evaluate((el) => el.getBoundingClientRect().width)
    ).toBeGreaterThan(800)
    const card = directory.getByRole('link', { name: 'Mihon', exact: true })
    expect(await card.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('2px')
    await card.click()
    await page.waitForURL('**/ext/mihon')
    const missing = await page.goto(origin + '/missing-artwork-probe')
    expect(missing?.status()).toBe(404)
    const art = page.locator('.not-found-art')
    expect(await art.getAttribute('src')).toBe('/asset/404.gif')
    await expect
      .poll(() => art.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0)
    const ina = page.getByRole('heading').getByRole('img', { name: 'Inahuh' })
    expect(await ina.getAttribute('src')).toBe('/asset/inahuh.png')
    expect(await page.getByRole('button', { name: /animation/i }).count()).toBe(0)
    expect(await page.getByRole('button', { name: 'Search Wotaku' }).count()).toBe(0)
    const actions = page.locator('.recovery-actions .recovery-action')
    expect(await actions.first().innerText()).toBe('Report')
    await actions.first().click()
    await page.locator('.feedback-textarea').waitFor()
    expect(await page.locator('.fb-type-select').count()).toBe(0)
    expect(await page.locator('.feedback-wrap .tip').count()).toBe(0)
  } finally {
    await context.close()
  }
})

test('mirror and tooltip button spacing matches inline spacing on desktop and mobile', async () => {
  for (const [name, viewport, isMobile] of [
    ['desktop', { width: 1280, height: 852 }, false],
    ['mobile', { width: 393, height: 852 }, true]
  ] as const) {
    const context = await browser.newContext({
      viewport,
      isMobile,
      hasTouch: isMobile,
      reducedMotion: 'reduce'
    })
    try {
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin + '/websites')
      const ani = page.locator('td').filter({
        has: page.getByRole('link', { name: 'ani.pm', exact: true })
      })
      const infoTrigger = ani.getByRole('button', {
        name: 'More information about anipm'
      })
      await infoTrigger.waitFor()
      await ani
        .locator(isMobile ? '.tooltip-mobile' : '.v-popper--theme-wotaku-tooltip')
        .waitFor()

      const gaps = await ani.evaluate((cell, label) => {
        const link = cell.querySelector('a[href="https://anipm.pk/"]')
        const mirror = cell.querySelector('.mirror-btn > *')
        const tooltip = cell.querySelector(
          '.tooltip-mobile button > *, .v-popper--theme-wotaku-tooltip button > *'
        )
        if (!link || !mirror || !tooltip) {
          throw new Error(`Missing icon controls on ${label}`)
        }
        const linkRect = link.getBoundingClientRect()
        const mirrorRect = mirror.getBoundingClientRect()
        const tooltipRect = tooltip.getBoundingClientRect()
        return {
          nameToMirror: mirrorRect.left - linkRect.right,
          mirrorToInfo: tooltipRect.left - mirrorRect.right,
          mirrorWidth: mirrorRect.width,
          mirrorHeight: mirrorRect.height,
          tooltipWidth: tooltipRect.width,
          tooltipHeight: tooltipRect.height
        }
      }, name)
      const direct = page.locator('td').filter({
        has: page.getByRole('link', { name: 'Re:ANIME', exact: true })
      })
      const directGap = await direct.evaluate((cell, label) => {
        const link = cell.querySelector('a[href="https://reanime.cz/home"]')
        const mirror = cell.querySelector('a[href="https://reindex.to"] .icon-tip > *')
        if (!link || !mirror) throw new Error(`Missing direct mirror on ${label}`)
        const linkRect = link.getBoundingClientRect()
        const mirrorRect = mirror.getBoundingClientRect()
        return {
          gap: mirrorRect.left - linkRect.right,
          width: mirrorRect.width,
          height: mirrorRect.height
        }
      }, name)

      expect(gaps.mirrorToInfo).toBeGreaterThan(0)
      expect(directGap.gap).toBeGreaterThan(0)
      expect(Math.abs(gaps.mirrorToInfo - gaps.nameToMirror)).toBeLessThan(0.75)
      expect(Math.abs(directGap.gap - gaps.nameToMirror)).toBeLessThan(0.75)
      for (const [width, height] of [
        [gaps.mirrorWidth, gaps.mirrorHeight],
        [gaps.tooltipWidth, gaps.tooltipHeight],
        [directGap.width, directGap.height]
      ]) {
        expect(width).toBeGreaterThanOrEqual(19.1)
        expect(height).toBeGreaterThanOrEqual(19.1)
        expect(Math.abs(width - height)).toBeLessThan(0.75)
      }
    } finally {
      await context.close()
    }
  }
})

test('table icon links and information tooltips work in both themes', async () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    const context = await browser.newContext({ colorScheme, serviceWorkers: 'block' })
    try {
      const page = await context.newPage()
      await context.route('https://**', (route) => route.abort())
      await page.goto(origin + '/websites')
      const ani = page.locator('td').filter({
        has: page.getByRole('link', { name: 'ani.pm', exact: true })
      })
      expect(await ani.getByRole('button', { name: 'Mirrors' }).count()).toBe(1)
      const elscione = page.locator('td').filter({
        has: page.getByRole('link', { name: "Elscione's Library", exact: true })
      })
      expect(
        await elscione.getByRole('img', { name: 'Direct / HTTP(S) Download' }).count()
      ).toBe(1)
      expect(await elscione.locator('a[href="https://server.elsci.one/"]').count()).toBe(
        1
      )
      for (const title of ['anipm', 'AnimeStream']) {
        const trigger = page.getByRole('button', {
          name: `More information about ${title}`
        })
        await trigger.focus()
        await trigger.press('Enter')
        await page.getByRole('heading', { name: title, exact: true }).waitFor()
        await trigger.press('Escape')
        await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
      }
    } finally {
      await context.close()
    }
  }
})

test('heading section menu toggles the feedback card and keeps anchor symbols', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/software')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    expect(await page.locator('.header-anchor').first().isVisible()).toBe(true)
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue('--wotaku-header-anchor-symbol')
          .trim()
          .replace(/^['"]|['"]$/g, '')
      )
    ).toBe('#')

    const trigger = page.getByRole('button', {
      name: 'Section actions for Android',
      exact: true,
      includeHidden: true
    })
    const menu = page.locator('.mobile-sheet-card').filter({
      has: page.locator('.mobile-sheet-title', { hasText: /^Android$/ })
    })
    const sheet = page.getByRole('dialog', { name: 'Send Feedback', exact: true })

    expect(await trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(await trigger.getAttribute('aria-expanded')).toBe('false')
    await trigger.tap()
    await menu.waitFor()
    expect(await trigger.getAttribute('aria-expanded')).toBe('true')
    expect(
      await page
        .getByRole('dialog', { name: 'Android', exact: true })
        .evaluate((el) => !el.closest('[aria-hidden="true"]'))
    ).toBe(true)

    const feedbackItem = menu
      .locator('.section-menu-item')
      .filter({ hasText: /^Share Feedback$/ })

    await feedbackItem.tap()
    await sheet.waitFor()
    expect(await menu.isVisible()).toBe(true)
    expect(
      await page.evaluate(() => {
        const cards = [...document.querySelectorAll<HTMLElement>('.mobile-sheet-card')]
        const title = (card: HTMLElement) =>
          card.querySelector('.mobile-sheet-title')?.textContent?.trim()
        const feedback = cards.find((card) => title(card) === 'Send Feedback')
        const sectionMenu = cards.find((card) => title(card) === 'Android')
        if (!feedback || !sectionMenu) return false
        const feedbackRect = feedback.getBoundingClientRect()
        const menuRect = sectionMenu.getBoundingClientRect()
        const x = Math.round(menuRect.left + menuRect.width / 2)
        const y = Math.round(Math.max(feedbackRect.top, menuRect.top) + 12)
        return (
          Number(getComputedStyle(feedback).zIndex) >
            Number(getComputedStyle(sectionMenu).zIndex) &&
          document.elementFromPoint(x, y)?.closest('.mobile-sheet-card') === feedback
        )
      })
    ).toBe(true)
    expect(await sheet.evaluate((el) => !el.closest('[aria-hidden="true"]'))).toBe(true)
    expect(await page.locator('.feedback-textarea').isVisible()).toBe(true)
    expect(await trigger.getAttribute('aria-expanded')).toBe('true')
    expect(
      await sheet.getByRole('button', { name: 'Close feedback', exact: true }).count()
    ).toBe(0)
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.activeElement?.classList.contains('feedback-textarea')
        )
      )
      .toBe(true)

    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'hidden' })
    await expect.poll(() => page.locator('.feedback-wrap').count()).toBe(0)
    expect(await menu.isVisible()).toBe(true)
    await expect
      .poll(() => feedbackItem.evaluate((el) => el === document.activeElement))
      .toBe(true)

    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    expect(await trigger.getAttribute('aria-expanded')).toBe('false')
    await expect
      .poll(() => trigger.evaluate((el) => el === document.activeElement))
      .toBe(true)

    await trigger.tap()
    await menu.waitFor()
    await feedbackItem.tap()
    await sheet.waitFor()
    expect(await menu.isVisible()).toBe(true)
    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'hidden' })
    await expect.poll(() => page.locator('.feedback-wrap').count()).toBe(0)
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
  } finally {
    await context.close()
  }
})

test('missing page report opens feedback in a phone drawer', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/missing-artwork-probe')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    const report = page.getByRole('button', { name: 'Report', exact: true })
    expect(await report.getAttribute('aria-haspopup')).toBe('dialog')
    await report.tap()

    const sheet = page.getByRole('dialog', { name: 'Send Feedback', exact: true })
    await sheet.waitFor()
    expect(await page.locator('.feedback-textarea').isVisible()).toBe(true)
    expect(await page.locator('.fb-type-select').count()).toBe(0)
    expect(await page.locator('.feedback-wrap .tip').count()).toBe(0)
    expect(await sheet.evaluate((el) => !el.closest('[aria-hidden="true"]'))).toBe(true)
    expect(
      await sheet.getByRole('button', { name: 'Close feedback', exact: true }).count()
    ).toBe(0)

    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'hidden' })
    await expect
      .poll(() => report.evaluate((el) => el === document.activeElement))
      .toBe(true)
  } finally {
    await context.close()
  }
})

test('mobile section menu opens drawer and nested submenu drawers', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce'
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/misc')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    const card = (title: string) =>
      page.locator('.mobile-sheet-card').filter({
        has: page.locator('.mobile-sheet-title', {
          hasText: new RegExp(`^${title}$`)
        })
      })
    const trigger = page.locator('h2#database .section-menu-trigger')
    const root = card('Database')
    const tabsDrawer = card('Share Tabs')
    const collapsiblesDrawer = card('Share Collapsibles')
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText())

    expect(await trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(await trigger.getAttribute('aria-expanded')).toBe('false')
    await trigger.tap()
    await root.waitFor()
    expect(await trigger.getAttribute('aria-expanded')).toBe('true')
    expect(
      await page
        .getByRole('dialog', { name: 'Database', exact: true })
        .evaluate((el) => !el.closest('[aria-hidden="true"]'))
    ).toBe(true)

    const tabsTrigger = root
      .locator('.section-menu-item')
      .filter({ hasText: /^Share Tabs$/ })
    const collapsiblesTrigger = root
      .locator('.section-menu-item')
      .filter({ hasText: /^Share Collapsibles$/ })

    await tabsTrigger.tap()
    await tabsDrawer.waitFor()
    expect(await root.isVisible()).toBe(true)
    expect(await tabsTrigger.getAttribute('aria-expanded')).toBe('true')
    expect(await collapsiblesTrigger.getAttribute('aria-expanded')).toBe('false')
    await expect
      .poll(() => tabsDrawer.locator('.section-menu-item').allTextContents())
      .toEqual(['General', 'Anime', 'Manga', 'Novels', 'Production', 'Events'])

    await page.keyboard.press('Escape')
    await tabsDrawer.waitFor({ state: 'hidden' })
    expect(await root.isVisible()).toBe(true)
    expect(await tabsTrigger.getAttribute('aria-expanded')).toBe('false')
    await expect
      .poll(() => tabsTrigger.evaluate((el) => el === document.activeElement))
      .toBe(true)

    await collapsiblesTrigger.tap()
    await collapsiblesDrawer.waitFor()
    await expect
      .poll(() =>
        collapsiblesDrawer.locator('.section-menu-group-label').allTextContents()
      )
      .toEqual(['Database', 'General'])
    expect(await collapsiblesTrigger.getAttribute('aria-expanded')).toBe('true')
    expect(await tabsTrigger.getAttribute('aria-expanded')).toBe('false')

    await page.keyboard.press('Escape')
    await collapsiblesDrawer.waitFor({ state: 'hidden' })
    await expect
      .poll(() => collapsiblesTrigger.evaluate((el) => el === document.activeElement))
      .toBe(true)

    await tabsTrigger.tap()
    await tabsDrawer.waitFor()
    await tabsDrawer
      .locator('.section-menu-item')
      .filter({ hasText: /^Anime$/ })
      .tap()
    await tabsDrawer.waitFor({ state: 'hidden' })
    await root.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe('https://wotaku.wiki/misc?t=anime')
    await expect
      .poll(() => trigger.evaluate((el) => el === document.activeElement))
      .toBe(true)
    expect(await trigger.getAttribute('aria-expanded')).toBe('false')

    await trigger.tap()
    await root.waitFor()
    await root
      .locator('.section-menu-item')
      .filter({ hasText: /^Share Database$/ })
      .tap()
    await root.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe('https://wotaku.wiki/misc#database')
    await expect
      .poll(() => trigger.evaluate((el) => el === document.activeElement))
      .toBe(true)
  } finally {
    await context.close()
  }
})

test('section menu hides unavailable actions and copies links with a toast', async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 852 },
    reducedMotion: 'reduce'
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    const ready = () =>
      page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
    const menu = page.locator(
      '.section-menu-content:not(.section-menu-subcontent):visible'
    )
    const submenu = page.locator('.section-menu-subcontent:visible')
    const toast = page.locator('.copy-toast')
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText())

    await page.goto(origin + '/guides/tech/adblock')
    await ready()

    // Hide unavailable share actions.
    await page
      .getByRole('button', { name: 'Section actions for Browser', exact: true })
      .click()
    await menu.waitFor()
    expect(
      await menu
        .getByRole('menuitem', { name: 'Share Feedback', exact: true })
        .isVisible()
    ).toBe(true)
    expect(
      await menu
        .getByRole('menuitemcheckbox', { name: 'Bookmark Browser', exact: true })
        .isVisible()
    ).toBe(true)
    expect(
      await menu.getByRole('menuitem', { name: 'Share Browser', exact: true }).isVisible()
    ).toBe(true)
    expect(
      await menu.getByRole('menuitem', { name: 'Share Tabs', exact: true }).count()
    ).toBe(0)
    expect(
      await menu.getByRole('menuitem', { name: 'Share Subsection', exact: true }).count()
    ).toBe(0)
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })

    // Hidden generated h3s produce no subsections.
    const generalTrigger = page.getByRole('button', {
      name: 'Section actions for General',
      exact: true
    })
    await generalTrigger.click()
    await menu.waitFor()
    expect(
      await menu.getByRole('menuitem', { name: 'Share Tabs', exact: true }).isVisible()
    ).toBe(true)
    const shareCollapsiblesTrigger = menu.getByRole('menuitem', {
      name: 'Share Collapsibles',
      exact: true
    })
    expect(await shareCollapsiblesTrigger.isVisible()).toBe(true)
    expect(
      await shareCollapsiblesTrigger
        .locator('[class~="i-hugeicons:square-chevron-right"]')
        .count()
    ).toBe(1)
    expect(
      await menu.getByRole('menuitem', { name: 'Share Subsection', exact: true }).count()
    ).toBe(0)

    await menu.getByRole('menuitem', { name: 'Share General', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe('https://wotaku.wiki/guides/tech/adblock#general')
    await toast.waitFor()
    expect(await toast.textContent()).toContain('Link copied to clipboard')

    const pageUrl = page.url()
    await generalTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Tabs', exact: true }).click()
    await submenu.waitFor()
    await expect
      .poll(() => submenu.getByRole('menuitem').allTextContents())
      .toEqual(['Extension', 'Filters', 'Apps', 'Cloud DNS', 'Self-Hosted DNS'])
    expect(await submenu.locator('.section-menu-group-label').count()).toBe(0)
    expect(
      await submenu
        .getByRole('menuitem', { name: 'Cloud DNS', exact: true })
        .locator('[class~="i-hugeicons:square-chevron-right"]')
        .count()
    ).toBe(0)
    await submenu.getByRole('menuitem', { name: 'Cloud DNS', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe('https://wotaku.wiki/guides/tech/adblock?t=cloud-dns')
    expect(page.url()).toBe(pageUrl)
    await toast.waitFor()
    expect(await toast.isVisible()).toBe(true)

    // Collapsibles stay separate, including inactive tabs from the build index.
    await generalTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Collapsibles', exact: true }).click()
    await submenu.waitFor()
    await expect
      .poll(() => submenu.locator('.section-menu-group-label').allTextContents())
      .toEqual(['Cloud DNS'])
    await expect
      .poll(() => submenu.getByRole('menuitem').allTextContents())
      .toEqual(['Extra DNS info'])
    expect(
      await submenu
        .getByRole('menuitem', { name: 'Extra DNS info', exact: true })
        .locator('[class~="i-hugeicons:square-chevron-right"]')
        .count()
    ).toBe(0)
    await submenu.getByRole('menuitem', { name: 'Extra DNS info', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe('https://wotaku.wiki/guides/tech/adblock?t=cloud-dns&c=extra-dns-info')
    expect(page.url()).toBe(pageUrl)

    // Closed collapsibles hide subsections.
    await page.goto(origin + '/guides/anime/discrip')
    await ready()
    const tipsTrigger = page.getByRole('button', {
      name: 'Section actions for Tips / Q&A',
      exact: true
    })
    await tipsTrigger.click()
    await menu.waitFor()
    expect(
      await menu.getByRole('menuitem', { name: 'Share Subsection', exact: true }).count()
    ).toBe(0)
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })

    const details = page.locator(
      'details[data-collapsible-anchor="what-s-the-best-place-to-get-discs"]'
    )
    await details.locator('summary').click()
    expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true)
    await tipsTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Subsection', exact: true }).click()
    await submenu.waitFor()
    expect(await submenu.getByRole('menuitem').allTextContents()).toEqual([
      'Online Retailer',
      'Physical Retailer'
    ])
    await submenu.getByRole('menuitem', { name: 'Online Retailer', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe(
        'https://wotaku.wiki/guides/anime/discrip?c=what-s-the-best-place-to-get-discs#online-retailer'
      )
    await toast.waitFor()
    expect(await toast.isVisible()).toBe(true)
    await expect.poll(() => toast.count(), { timeout: 6000 }).toBe(0)

    // Tabs under an H3 use it as the group label.
    await page.goto(origin + '/glossary/manga')
    await ready()
    // Wait for lazy images to settle before scrolling.
    await page.evaluate(() => {
      document.querySelectorAll('img').forEach((image) => {
        image.loading = 'eager'
      })
    })
    await page.waitForFunction(() =>
      [...document.images].every((image) => image.complete)
    )
    await page
      .getByRole('button', { name: 'Section actions for Technical Terms', exact: true })
      .click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Tabs', exact: true }).click()
    await submenu.waitFor()
    expect(await submenu.locator('.section-menu-group-label').allTextContents()).toEqual([
      'Moiré / Moire'
    ])
    expect(await submenu.getByRole('menuitem').allTextContents()).toEqual([
      'Artist-side',
      'Publisher-side',
      'Reader-side'
    ])
    await submenu.getByRole('menuitem', { name: 'Artist-side', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe('https://wotaku.wiki/glossary/manga?t=artist-side')
  } finally {
    await context.close()
  }
})

test('section menu lists collapsibles from tabs and top-level sections', async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 852 },
    reducedMotion: 'reduce'
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    const indexRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().endsWith('/collapsible-index.json'))
        indexRequests.push(request.url())
    })
    const ready = () =>
      page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
    const menu = page.locator(
      '.section-menu-content:not(.section-menu-subcontent):visible'
    )
    const submenu = page.locator('.section-menu-subcontent:visible')
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText())

    await page.goto(origin + '/misc')
    await ready()

    const databaseTrigger = page.getByRole('button', {
      name: 'Section actions for Database',
      exact: true
    })
    await databaseTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Tabs', exact: true }).click()
    await submenu.waitFor()
    await expect
      .poll(() => submenu.getByRole('menuitem').allTextContents())
      .toEqual(['General', 'Anime', 'Manga', 'Novels', 'Production', 'Events'])
    expect(await submenu.locator('.section-menu-group-label').count()).toBe(0)
    expect(
      await submenu.locator('[class~="i-hugeicons:square-chevron-right"]').count()
    ).toBe(0)
    await submenu.getByRole('menuitem', { name: 'General', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe('https://wotaku.wiki/misc?t=general')

    await databaseTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Collapsibles', exact: true }).click()
    await submenu.waitFor()
    await expect
      .poll(() => submenu.getByRole('menuitem').allTextContents())
      .toEqual(['Related resources', 'More', 'Others', 'The More You Know'])
    expect(await submenu.locator('.section-menu-group-label').allTextContents()).toEqual([
      'Database',
      'General'
    ])
    expect(
      await submenu.locator('.section-menu-separator.section-menu-group-divider').count()
    ).toBe(0)
    expect(
      await submenu.locator('[class~="i-hugeicons:square-chevron-right"]').count()
    ).toBe(0)
    await submenu
      .getByRole('menuitem', { name: 'The More You Know', exact: true })
      .click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe('https://wotaku.wiki/misc?t=general&c=the-more-you-know')

    // H2-direct collapsibles use the section H2.
    await databaseTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Collapsibles', exact: true }).click()
    await submenu.waitFor()
    await submenu
      .getByRole('menuitem', { name: 'Related resources', exact: true })
      .click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe('https://wotaku.wiki/misc?c=related-resources')

    // Unrendered-tab collapsibles come from the build index.
    await page.goto(origin + '/misc')
    await ready()
    expect(await page.locator('details[data-collapsible-anchor="twitter"]').count()).toBe(
      0
    )
    const portalsTrigger = page.getByRole('button', {
      name: 'Section actions for Portals',
      exact: true
    })
    await portalsTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Tabs', exact: true }).click()
    await submenu.waitFor()
    await expect
      .poll(() => submenu.getByRole('menuitem').allTextContents())
      .toEqual([
        'General',
        'Anime',
        'Manga & Novels',
        'Stats & More',
        'Retro Archives & Blogs'
      ])
    expect(await submenu.locator('.section-menu-group-label').count()).toBe(0)
    expect(
      await submenu.locator('[class~="i-hugeicons:square-chevron-right"]').count()
    ).toBe(0)
    await submenu.getByRole('menuitem', { name: 'General', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })

    await portalsTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Collapsibles', exact: true }).click()
    await submenu.waitFor()
    await expect
      .poll(() => submenu.getByRole('menuitem').allTextContents())
      .toEqual(['Twitter'])
    expect(await submenu.locator('.section-menu-group-label').allTextContents()).toEqual([
      'Retro Archives & Blogs'
    ])
    expect(
      await submenu
        .getByRole('menuitem', { name: 'Twitter', exact: true })
        .locator('[class~="i-hugeicons:square-chevron-right"]')
        .count()
    ).toBe(0)
    await submenu.getByRole('menuitem', { name: 'Twitter', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe('https://wotaku.wiki/misc?t=retro-archives-blogs&c=twitter')
    expect(indexRequests).toEqual([])
  } finally {
    await context.close()
  }
})

test('section menus prewarm only while their triggers are visible', async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 600 },
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/misc')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    const menus = page.locator('.section-menu-content')
    const visibleTriggers = () =>
      page.locator('.section-menu-trigger').evaluateAll(
        (triggers) =>
          triggers.filter((trigger) => {
            const rect = trigger.getBoundingClientRect()
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              rect.bottom > 0 &&
              rect.top < window.innerHeight
            )
          }).length
      )

    await expect
      .poll(async () => (await menus.count()) === (await visibleTriggers()))
      .toBe(true)
    expect(await visibleTriggers()).toBeGreaterThan(0)
    expect(await menus.count()).toBeLessThan(
      await page.locator('.section-menu-trigger').count()
    )

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(() => menus.count()).toBe(0)

    await page.evaluate(() => window.scrollTo(0, 0))
    await expect
      .poll(async () => (await menus.count()) === (await visibleTriggers()))
      .toBe(true)
  } finally {
    await context.close()
  }
})

test('section menu builds nested tab URLs and supports keyboard and pointer access', async () => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 852 },
    reducedMotion: 'reduce'
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    const ready = () =>
      page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
    const menu = page.locator(
      '.section-menu-content:not(.section-menu-subcontent):visible'
    )
    const submenu = page.locator('.section-menu-subcontent:visible')
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText())

    await page.goto(origin + '/guides/tech/adblock')
    await ready()

    // Inject nested tabs and a subsection.
    await page.evaluate(() => {
      const heading = document.getElementById('browser')!
      let last: Element = heading
      while (
        last.nextElementSibling &&
        !/^H[12]$/.test(last.nextElementSibling.tagName)
      ) {
        last = last.nextElementSibling
      }
      const wrapper = document.createElement('div')
      wrapper.id = 'synthetic-section'
      wrapper.innerHTML = `
        <div class="plugin-tabs">
          <div class="plugin-tabs--tab-list" role="tablist">
            <button type="button" role="tab" class="plugin-tabs--tab" data-tab-anchor="outer-a" aria-selected="true">Outer A</button>
            <button type="button" role="tab" class="plugin-tabs--tab" data-tab-anchor="outer-b" aria-selected="false">Outer B</button>
          </div>
          <div class="plugin-tabs--content" role="tabpanel" data-tab-anchor="outer-a">
            <div class="plugin-tabs">
              <div class="plugin-tabs--tab-list" role="tablist">
                <button type="button" role="tab" class="plugin-tabs--tab" data-tab-anchor="inner-a" aria-selected="true">Inner A</button>
                <button type="button" role="tab" class="plugin-tabs--tab" data-tab-anchor="inner-b" aria-selected="false">Inner B</button>
              </div>
              <div class="plugin-tabs--content" role="tabpanel" data-tab-anchor="inner-a">
                <h3 id="synthetic-subsection">Synthetic subsection</h3>
              </div>
            </div>
          </div>
          <div class="plugin-tabs--content" role="tabpanel" data-tab-anchor="outer-b">Outer B content</div>
        </div>
      `
      last.insertAdjacentElement('afterend', wrapper)
    })

    const browserTrigger = page.getByRole('button', {
      name: 'Section actions for Browser',
      exact: true
    })
    await browserTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Tabs', exact: true }).click()
    await submenu.waitFor()
    expect(await submenu.getByRole('menuitem').allTextContents()).toEqual([
      'Outer A',
      'Outer B',
      'Inner A',
      'Inner B'
    ])
    await submenu.getByRole('menuitem', { name: 'Inner B', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe('https://wotaku.wiki/guides/tech/adblock?t=outer-a,inner-b')

    await browserTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Subsection', exact: true }).click()
    await submenu.waitFor()
    await submenu
      .getByRole('menuitem', { name: 'Synthetic subsection', exact: true })
      .click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe(
        'https://wotaku.wiki/guides/tech/adblock?t=outer-a,inner-a#synthetic-subsection'
      )

    // Only the button opens the menu.
    await page.goto(origin + '/guides/tech/adblock')
    await ready()
    const generalHeading = page.locator('h2#general')
    const generalTrigger = page.getByRole('button', {
      name: 'Section actions for General',
      exact: true,
      includeHidden: true
    })
    await page.evaluate(() => {
      const state = window as Window & { __contextMenuPrevented?: boolean }
      document.addEventListener(
        'contextmenu',
        (event) => {
          state.__contextMenuPrevented = event.defaultPrevented
        },
        { once: true }
      )
    })
    await generalTrigger.click({ button: 'right' })
    await expect.poll(() => menu.count()).toBe(0)
    expect(
      await page.evaluate(
        () =>
          (window as Window & { __contextMenuPrevented?: boolean }).__contextMenuPrevented
      )
    ).toBe(true)
    await generalHeading.click({ button: 'right', position: { x: 4, y: 4 } })
    await expect.poll(() => menu.count()).toBe(0)
    await generalHeading.click({ position: { x: 4, y: 4 } })
    await expect.poll(() => menu.count()).toBe(0)

    // Keyboard open, select, and Escape restore focus.
    await generalTrigger.focus()
    await page.keyboard.press('Enter')
    await menu.waitFor()
    expect(await generalTrigger.getAttribute('aria-expanded')).toBe('true')
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    expect(await generalTrigger.getAttribute('aria-expanded')).toBe('false')
    expect(await generalTrigger.evaluate((el) => el === document.activeElement)).toBe(
      true
    )

    await page.keyboard.press('Enter')
    await menu.waitFor()
    await expect.poll(() => menu.locator('[data-highlighted]').count()).toBeGreaterThan(0)
    for (let step = 0; step < 8; step += 1) {
      const highlighted = await menu.locator('[data-highlighted]').allTextContents()
      if (highlighted.some((text) => text.includes('Share General'))) break
      await page.keyboard.press('ArrowDown')
    }
    expect(
      (await menu.locator('[data-highlighted]').allTextContents()).join(' ')
    ).toContain('Share General')
    await page.keyboard.press('Enter')
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe('https://wotaku.wiki/guides/tech/adblock#general')
  } finally {
    await context.close()
  }
})

test('icon hints open on touch, fit the viewport, and dismiss cleanly', async () => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    const tip = await page.evaluate(() => {
      const candidates = [
        ...document.querySelectorAll<HTMLElement>('.icon-tip[data-tip]')
      ].filter(
        (element) =>
          !element.closest('button, a[href], summary, [role="button"]') &&
          element.getClientRects().length > 0 &&
          getComputedStyle(element).visibility !== 'hidden'
      )
      candidates.sort(
        (a, b) => (b.dataset.tip?.length ?? 0) - (a.dataset.tip?.length ?? 0)
      )
      const target = candidates[0]
      if (!target) return null
      target.setAttribute('data-test-icon-tip', '')
      return target.dataset.tip ?? null
    })
    expect(tip).not.toBeNull()

    const icon = page.locator('[data-test-icon-tip]')
    const popup = page.locator('.icon-tip-popup')
    await icon.scrollIntoViewIfNeeded()
    expect(await popup.getAttribute('aria-hidden')).toBe('true')

    await icon.tap()
    await expect.poll(() => popup.getAttribute('aria-hidden')).toBe('false')
    expect(await popup.textContent()).toBe(tip)
    const bounds = await popup.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      return {
        left: rect.left,
        right: rect.right,
        viewportWidth: innerWidth,
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth
      }
    })
    expect(bounds.left).toBeGreaterThanOrEqual(7.5)
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth - 7.5)
    expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth + 1)

    await icon.tap()
    await expect.poll(() => popup.getAttribute('aria-hidden')).toBe('true')

    await icon.tap()
    await expect.poll(() => popup.getAttribute('aria-hidden')).toBe('false')
    await page.touchscreen.tap(4, 400)
    await expect.poll(() => popup.getAttribute('aria-hidden')).toBe('true')

    // Interactive icon buttons keep their own action and mobile sheet.
    const interactive = page.locator('button.icon-tip:visible').first()
    await interactive.scrollIntoViewIfNeeded()
    await interactive.tap()
    await page.locator('.mobile-sheet-card').waitFor()
    expect(await popup.getAttribute('aria-hidden')).toBe('true')
  } finally {
    await context.close()
  }
})

test('expanding a table on mobile keeps its horizontal and page scroll position', async () => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    await page.evaluate(() => {
      const label = [...document.querySelectorAll<HTMLElement>('.table-more-label')].find(
        (element) => {
          const scroll = element.closest<HTMLElement>('.table-scroll')
          return scroll && scroll.scrollWidth > scroll.clientWidth + 100
        }
      )
      if (!label) throw new Error('No wide table-more table found')
      const scroll = label.closest<HTMLElement>('.table-scroll')!
      const checkbox = scroll.querySelector<HTMLInputElement>('.table-more-checkbox')!
      checkbox.checked = false
      label.scrollIntoView({ block: 'center' })
      scroll.scrollLeft = 0
      label.setAttribute('data-test-table-more', '')
    })

    const label = page.locator('[data-test-table-more]')
    const before = await label.evaluate((element) => {
      const scroll = element.closest<HTMLElement>('.table-scroll')!
      const rect = element.getBoundingClientRect()
      return {
        pageY: scrollY,
        scrollLeft: scroll.scrollLeft,
        centerY: rect.top + rect.height / 2
      }
    })
    expect(before.scrollLeft).toBe(0)

    const width = page.viewportSize()!.width
    await page.touchscreen.tap(width / 2, before.centerY)
    await expect
      .poll(() =>
        label.evaluate(
          (element) =>
            element
              .closest('.table-scroll')!
              .querySelector<HTMLInputElement>('.table-more-checkbox')!.checked
        )
      )
      .toBe(true)

    const expanded = await label.evaluate((element) => {
      const scroll = element.closest<HTMLElement>('.table-scroll')!
      const hidden = [...scroll.querySelectorAll<HTMLElement>('tbody.table-more-hidden')]
      const icon = element.querySelector<HTMLElement>('.table-more-icon')!
      return {
        pageY: scrollY,
        scrollLeft: scroll.scrollLeft,
        hiddenDisplay: hidden.map((tbody) => getComputedStyle(tbody).display),
        iconTransform: getComputedStyle(icon).transform,
        moreDisplay: getComputedStyle(element.querySelector('.table-more-text--more')!)
          .display,
        lessDisplay: getComputedStyle(element.querySelector('.table-more-text--less')!)
          .display
      }
    })
    expect(expanded.pageY).toBe(before.pageY)
    expect(expanded.scrollLeft).toBe(0)
    expect(expanded.hiddenDisplay.length).toBeGreaterThan(0)
    expect(expanded.hiddenDisplay[0]).toBe('table-row-group')
    expect(expanded.iconTransform).toContain('-1')
    expect(expanded.moreDisplay).toBe('none')
    expect(expanded.lessDisplay).not.toBe('none')

    const collapsedCenterY = await label.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      return rect.top + rect.height / 2
    })
    await page.touchscreen.tap(width / 2, collapsedCenterY)
    await expect
      .poll(() =>
        label.evaluate(
          (element) =>
            element
              .closest('.table-scroll')!
              .querySelector<HTMLInputElement>('.table-more-checkbox')!.checked
        )
      )
      .toBe(false)
    const collapsed = await label.evaluate((element) => {
      const scroll = element.closest<HTMLElement>('.table-scroll')!
      const hidden = [...scroll.querySelectorAll<HTMLElement>('tbody.table-more-hidden')]
      return {
        pageY: scrollY,
        scrollLeft: scroll.scrollLeft,
        hiddenDisplay: hidden.map((tbody) => getComputedStyle(tbody).display),
        iconTransform: getComputedStyle(element.querySelector('.table-more-icon')!)
          .transform
      }
    })
    expect(collapsed.pageY).toBe(before.pageY)
    expect(collapsed.scrollLeft).toBe(0)
    expect(collapsed.hiddenDisplay.every((display) => display === 'none')).toBe(true)
    expect(collapsed.iconTransform).not.toContain('-1')
  } finally {
    await context.close()
  }
})
