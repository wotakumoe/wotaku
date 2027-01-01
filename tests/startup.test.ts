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

test('production first paint always uses the island on mobile and tablet and hydrates working controls', async () => {
  for (const [width, style, colorScheme] of [
    [393, 'island', 'light'],
    [393, 'island', 'dark'],
    [320, 'island', 'light'],
    [393, 'classic', 'light'],
    [768, 'island', 'light'],
    [820, 'classic', 'light'],
    [959, 'island', 'light'],
    [1280, 'island', 'light']
  ] as const) {
    const compact = width < 960
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      hasTouch: compact,
      isMobile: compact,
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
      const island = width < 960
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
        const expectedSize = width >= 768 ? 48 : 40
        const expectedIcon = width >= 768 ? 20 : 18
        for (const selector of [
          '.mobile-island-logo',
          '.nav-action--search',
          '.mobile-island-navigation'
        ]) {
          const box = (await controls.locator(selector).boundingBox())!
          expect(Math.round(box.width)).toBe(expectedSize)
          expect(Math.round(box.height)).toBe(expectedSize)
        }
        const navigationIcon = (await controls
          .locator('.mobile-island-navigation-icon')
          .boundingBox())!
        expect(Math.round(navigationIcon.width)).toBe(expectedIcon)
        expect(Math.round(navigationIcon.height)).toBe(expectedIcon)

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

test('mobile island hiding uses a gentler exit transition and fully clears the viewport', async () => {
  for (const width of [390, 820]) {
    for (const floating of [true, false]) {
      const height = width >= 768 ? 1180 : 844
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'no-preference'
      })

      try {
        await context.addInitScript((value) => {
          localStorage.setItem('preference-mobile-nav-floating', value)
          localStorage.setItem('preference-effects-v2', 'on')
        }, String(floating))
        await context.route('https://**', (route) => route.abort())
        const page = await context.newPage()
        await page.goto(origin + '/software')
        await page.waitForFunction(
          () =>
            !document.documentElement.classList.contains('mobile-navigation-pending') &&
            !document.documentElement.classList.contains('effects-disabled')
        )
        const island = page.getByRole('group', {
          name: 'Mobile site controls',
          includeHidden: true
        })
        await island.waitFor({ state: 'visible' })

        const visibleTransition = await island.evaluate((el) => {
          const style = getComputedStyle(el)
          return {
            duration: style.transitionDuration,
            easing: style.transitionTimingFunction
          }
        })
        expect(visibleTransition).toEqual({
          duration: '0.25s, 0.2s',
          easing: 'cubic-bezier(0.16, 1, 0.3, 1), ease'
        })

        await page.evaluate(() => window.scrollTo(0, 600))
        await page.waitForFunction(() =>
          document.querySelector('.mobile-island')?.classList.contains('hidden')
        )

        const hiddenState = await island.evaluate((el) => {
          const style = getComputedStyle(el)
          return {
            duration: style.transitionDuration,
            easing: style.transitionTimingFunction
          }
        })
        expect(hiddenState.duration).toBe('0.3s, 0.22s')
        expect(hiddenState.easing).toBe('cubic-bezier(0.4, 0, 0.2, 1), ease')

        await page.waitForTimeout(350)
        expect(
          await island.evaluate((el) => el.getBoundingClientRect().top)
        ).toBeGreaterThanOrEqual(height)
      } finally {
        await context.close()
      }
    }
  }
})

test('mobile site footer clears the navigation controls in both navbar styles', async () => {
  for (const width of [390, 820]) {
    for (const floating of [true, false]) {
      const context = await browser.newContext({
        viewport: { width, height: width >= 768 ? 1180 : 844 },
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'reduce'
      })

      try {
        await context.addInitScript((value) => {
          localStorage.setItem('preference-mobile-nav-floating', value)
          localStorage.setItem('preference-effects-v2', 'on')
        }, String(floating))
        await context.route('https://**', (route) => route.abort())
        const page = await context.newPage()
        await page.goto(origin + '/')
        await page.waitForFunction(
          () => !document.documentElement.classList.contains('mobile-navigation-pending')
        )
        await page.evaluate(() => document.fonts.ready)
        await page.evaluate(() =>
          window.scrollTo(0, document.documentElement.scrollHeight)
        )
        await page.waitForFunction(
          () => !document.querySelector('.mobile-island')?.classList.contains('hidden')
        )

        const layout = await page.evaluate(() => {
          const footer = document.querySelector<HTMLElement>('.site-footer')!
          const center = footer.querySelector<HTMLElement>('.footer-center')!
          const island = document.querySelector<HTMLElement>('.mobile-island')!
          const centerBox = center.getBoundingClientRect()
          const islandBox = island.getBoundingClientRect()
          return {
            paddingBottom: parseFloat(getComputedStyle(footer).paddingBottom),
            gap: islandBox.top - centerBox.bottom,
            islandVisible: !island.classList.contains('hidden')
          }
        })
        expect(layout.paddingBottom).toBe(
          width >= 768 ? (floating ? 92 : 73) : floating ? 84 : 65
        )
        expect(layout.islandVisible).toBe(true)
        expect(layout.gap).toBeGreaterThanOrEqual(12)
        expect(layout.gap).toBeLessThanOrEqual(20)
      } finally {
        await context.close()
      }
    }
  }
})

test('prerendered mobile island honors the floating navbar preference before hydration', async () => {
  for (const width of [390, 820]) {
    for (const floating of [true, false]) {
      const context = await browser.newContext({
        viewport: { width, height: width >= 768 ? 1180 : 844 },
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
          page.evaluate(() =>
            document.documentElement.classList.contains('mobile-nav-bar')
          )
        const tablet = width >= 768
        const expectedSize = tablet ? 48 : 40
        const expectedIcon = tablet ? 20 : 18

        // Before hydration, the prerendered island must already match the pref.
        expect(await hasBarClass()).toBe(!floating)
        const before = (await controls.boundingBox())!

        if (floating) {
          expect(before.x).toBeGreaterThan(0)
          expect(before.width).toBeLessThan(width)
        } else {
          expect(before.x).toBe(0)
          expect(Math.round(before.width)).toBe(width)
        }

        // The settings gear is present in the prerendered island instead of
        // popping in once hydration removes the pending class.
        const gear = page.locator('.nav-settings-mobile')
        expect(await gear.isVisible()).toBe(true)
        const gearBox = (await gear.boundingBox())!
        expect(gearBox.y).toBeGreaterThanOrEqual(before.y)
        expect(gearBox.y + gearBox.height).toBeLessThanOrEqual(
          before.y + before.height + 1
        )
        expect(Math.round(gearBox.width)).toBe(expectedSize)
        expect(Math.round(gearBox.height)).toBe(expectedSize)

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
            controlSelectors.map((selector) =>
              page.locator(selector).first().boundingBox()
            )
          )
        const beforeControls = await controlBoxes()
        const beforeIcon = (await page
          .locator('.mobile-island-navigation-icon')
          .boundingBox())!
        expect(Math.round(beforeIcon.width)).toBe(expectedIcon)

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
        const afterIcon = (await page
          .locator('.mobile-island-navigation-icon')
          .boundingBox())!
        expect(Math.round(afterIcon.width)).toBe(expectedIcon)
      } finally {
        release()
        await context.close()
      }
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
    const compact = width < 960
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      hasTouch: compact,
      isMobile: compact,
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
        await page.keyboard.press('Tab')
      }

      if (compact) {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.getByRole('button', { name: 'Navigation', exact: true }).click()
        if (width === 320) {
          await page.getByRole('tab', { name: 'On this page', exact: true }).click()
        }
      } else if (width < 1280) {
        await page.getByRole('button', { name: 'On this page', exact: true }).click()
      }

      const outline = compact
        ? page.getByRole('dialog', { name: 'Navigation', exact: true })
        : page.getByRole('navigation', { name: 'On this page', exact: true })
      expect(await outline.getByRole('button', { name: /Bookmark/ }).count()).toBe(0)
      expect(await page.locator('.toc-bookmark-btn').count()).toBe(0)
      if (!compact && width < 1280) {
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

test('homepage cards stay put while the hero logo loads', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
    reducedMotion: 'reduce'
  })
  let release!: () => void
  const hero = new Promise<void>((resolve) => {
    release = resolve
  })

  try {
    await context.route('https://**', (route) => route.abort())
    await context.route('**/hero.svg', async (route) => {
      await hero
      await route.continue()
    })
    const page = await context.newPage()
    await page.goto(origin, { waitUntil: 'domcontentloaded' })
    expect(
      await page
        .locator('head link[rel="preload"][href="/asset/hero.svg"][as="image"]')
        .count()
    ).toBe(1)
    const logo = page.locator('.wotaku-hero-logo')
    await logo.waitFor()
    const cardTop = () =>
      page
        .locator('.home-features .card')
        .first()
        .evaluate((el) => Math.round(el.getBoundingClientRect().top))
    const logoBox = await logo.evaluate((el) => {
      const img = el as HTMLImageElement
      const rect = img.getBoundingClientRect()
      return { height: Math.round(rect.height), complete: img.complete }
    })
    expect(logoBox.complete).toBe(false)
    expect(logoBox.height).toBeGreaterThan(0)
    const before = await cardTop()

    release()
    await expect
      .poll(() =>
        logo.evaluate((el) => {
          const img = el as HTMLImageElement
          return img.complete && img.naturalWidth > 0
        })
      )
      .toBe(true)
    expect(await cardTop()).toBe(before)
  } finally {
    release()
    await context.close()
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
    expect(await pages[0].locator('h1').innerText()).toBe('Connection lost')
    expect(pages[0].url()).toBe(`${origin}/software?source=pwa#software`)
    await expect
      .poll(() =>
        pages[0]
          .locator('.offline-art')
          .evaluate((el: HTMLImageElement) => el.naturalWidth)
      )
      .toBeGreaterThan(0)
    await context.setOffline(false)
    await pages[0].getByRole('button', { name: 'Refresh' }).click()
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
    ['tablet', { width: 820, height: 1180 }, true],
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
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        link.after(probe)
        const linkRect = link.getBoundingClientRect()
        const mirrorRect = mirror.getBoundingClientRect()
        const tooltipRect = tooltip.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        probe.remove()
        const centerDelta = (rect: DOMRect) =>
          (rect.top + rect.bottom - probeRect.top - probeRect.bottom) / 2
        return {
          nameToMirror: mirrorRect.left - linkRect.right,
          mirrorToInfo: tooltipRect.left - mirrorRect.right,
          mirrorDelta: centerDelta(mirrorRect),
          tooltipDelta: centerDelta(tooltipRect),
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
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        link.after(probe)
        const linkRect = link.getBoundingClientRect()
        const mirrorRect = mirror.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        probe.remove()
        return {
          gap: mirrorRect.left - linkRect.right,
          delta:
            (mirrorRect.top + mirrorRect.bottom - probeRect.top - probeRect.bottom) / 2,
          width: mirrorRect.width,
          height: mirrorRect.height
        }
      }, name)
      const libraryHeader = page.locator('.dt-table thead th').filter({
        hasText: 'Library'
      })
      const header = await libraryHeader.first().evaluate((cell, mobile) => {
        const info = cell.querySelector(
          mobile
            ? '.tooltip-mobile button > *'
            : '.v-popper--theme-wotaku-tooltip button > *'
        )
        const refreshButton = cell.querySelector<HTMLElement>('.library-refresh')
        const refresh = refreshButton?.querySelector('span')
        if (!info || !refresh || !refreshButton) {
          throw new Error('Missing library header controls')
        }
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        refreshButton.after(probe)
        const infoRect = info.getBoundingClientRect()
        const refreshRect = refresh.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        probe.remove()
        const centerDelta = (rect: DOMRect) =>
          (rect.top + rect.bottom - probeRect.top - probeRect.bottom) / 2
        return {
          gap: refreshRect.left - infoRect.right,
          infoDelta: centerDelta(infoRect),
          refreshDelta: centerDelta(refreshRect),
          refreshMarginLeft: getComputedStyle(refreshButton).marginLeft
        }
      }, isMobile)

      expect(gaps.mirrorToInfo).toBeGreaterThan(0)
      expect(directGap.gap).toBeGreaterThan(0)
      expect(header.gap).toBeGreaterThan(0)
      expect(header.refreshMarginLeft).toBe('4px')
      expect(Math.abs(gaps.mirrorToInfo - gaps.nameToMirror)).toBeLessThan(0.75)
      expect(Math.abs(directGap.gap - gaps.nameToMirror)).toBeLessThan(0.75)
      for (const gap of [gaps.nameToMirror, gaps.mirrorToInfo, directGap.gap]) {
        expect(gap).toBeGreaterThan(3.25)
        expect(gap).toBeLessThan(4.75)
      }
      expect(Math.abs(gaps.mirrorDelta)).toBeLessThan(0.75)
      expect(Math.abs(gaps.tooltipDelta)).toBeLessThan(0.75)
      expect(Math.abs(directGap.delta)).toBeLessThan(0.75)
      expect(Math.abs(header.infoDelta)).toBeLessThan(0.75)
      expect(Math.abs(header.refreshDelta)).toBeLessThan(0.75)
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

test('inline emoji aliases and related controls align with surrounding text', async () => {
  for (const [name, viewport, isMobile] of [
    ['desktop', { width: 1280, height: 852 }, false],
    ['tablet', { width: 820, height: 1180 }, true],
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
      await page.goto(origin + '/japan/software')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      await page.evaluate(() => document.fonts.ready)

      const emoji = await page.evaluate((label) => {
        const checks: Array<[string, string, string]> = [
          ['cell .icon', '.wotaku-doc td .icon', 'span'],
          ['list .icon-tip', '.wotaku-doc li .icon-tip', 'span'],
          ['linked .icon-tip', '.wotaku-doc a .icon-tip', 'span'],
          ['cell .icon-tip', '.wotaku-doc td .icon-tip[data-tip]', 'span']
        ]
        return checks.map(([name, wrapperSelector, iconSelector]) => {
          const wrapper = document.querySelector(wrapperSelector)
          const icon = wrapper?.querySelector(iconSelector)
          if (!wrapper || !icon) {
            throw new Error(`Missing ${name} icon on ${label}`)
          }
          const probe = document.createElement('span')
          probe.style.cssText =
            'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
          wrapper.after(probe)
          const iconRect = icon.getBoundingClientRect()
          const wrapperRect = wrapper.getBoundingClientRect()
          const probeRect = probe.getBoundingClientRect()
          probe.remove()
          return {
            name,
            delta:
              (iconRect.top + iconRect.bottom - probeRect.top - probeRect.bottom) / 2,
            wrapperHeight: wrapperRect.height,
            iconHeight: iconRect.height
          }
        })
      }, name)

      for (const check of emoji) {
        expect(Math.abs(check.delta), `${name} ${check.name}`).toBeLessThan(0.75)
        expect(
          Math.abs(check.wrapperHeight - check.iconHeight),
          `${name} ${check.name} wrapper height`
        ).toBeLessThan(0.75)
      }

      await page.locator('#tab-decks-v-0').click()
      await page.locator('.wotaku-doc .highlight-pill').first().waitFor({
        state: 'visible'
      })
      const highlights = await page.evaluate((label) => {
        const pills = [
          ...document.querySelectorAll<HTMLElement>('.wotaku-doc .highlight-pill')
        ]
        if (!pills.length) throw new Error(`Missing highlight pills on ${label}`)
        return pills.map((pill) => {
          const probe = document.createElement('span')
          probe.style.cssText =
            'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
          pill.after(probe)
          const pillRect = pill.getBoundingClientRect()
          const probeRect = probe.getBoundingClientRect()
          probe.remove()
          return {
            text: pill.textContent?.trim() ?? '',
            delta: (pillRect.top + pillRect.bottom - probeRect.top - probeRect.bottom) / 2
          }
        })
      }, name)
      for (const check of highlights) {
        expect(Math.abs(check.delta), `${name} highlight ${check.text}`).toBeLessThan(
          0.75
        )
      }

      await page.locator('#tab-guides-v-0').click()
      await page.locator('.wotaku-doc .highlight-pill.has-link').first().waitFor({
        state: 'visible'
      })
      const linkedHighlight = await page.evaluate(() => {
        const pill = document.querySelector<HTMLElement>(
          '.wotaku-doc .highlight-pill.has-link'
        )
        const icon = pill?.querySelector<HTMLElement>('.link-icon')
        if (!pill || !icon) throw new Error('Missing linked highlight pill')
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        pill.after(probe)
        const pillRect = pill.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        const iconRect = icon.getBoundingClientRect()
        probe.remove()
        return {
          delta: (pillRect.top + pillRect.bottom - probeRect.top - probeRect.bottom) / 2,
          iconWidth: iconRect.width,
          iconRight: iconRect.right - pillRect.right,
          iconTop: iconRect.top - pillRect.top
        }
      })
      expect(Math.abs(linkedHighlight.delta), `${name} linked highlight`).toBeLessThan(
        0.75
      )
      expect(linkedHighlight.iconWidth).toBeGreaterThan(0)
      expect(linkedHighlight.iconRight).toBeGreaterThan(0)
      expect(linkedHighlight.iconTop).toBeLessThan(0)

      await page.goto(origin + '/tools')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      const related = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('.related-btn')]
        if (!buttons.length) throw new Error('Missing related controls')
        return buttons.map((button) => {
          const wrapper = button.closest('.related-wrapper')
          const icon = button.querySelector('span')
          if (!wrapper || !icon) throw new Error('Missing related wrapper')
          const probe = document.createElement('span')
          probe.style.cssText =
            'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
          wrapper.after(probe)
          const iconRect = icon.getBoundingClientRect()
          const wrapperRect = wrapper.getBoundingClientRect()
          const probeRect = probe.getBoundingClientRect()
          probe.remove()
          return {
            delta:
              (iconRect.top + iconRect.bottom - probeRect.top - probeRect.bottom) / 2,
            wrapperHeight: wrapperRect.height,
            iconHeight: iconRect.height
          }
        })
      })
      for (const check of related) {
        expect(Math.abs(check.delta), `${name} related control`).toBeLessThan(0.75)
        expect(
          Math.abs(check.wrapperHeight - check.iconHeight),
          `${name} related wrapper height`
        ).toBeLessThan(0.75)
      }

      await page.goto(origin + '/glossary/audio')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      const paragraphIcon = await page.evaluate(() => {
        const wrapper = document.querySelector('.wotaku-doc p .icon')
        const icon = wrapper?.querySelector('span')
        if (!wrapper || !icon) throw new Error('Missing paragraph icon')
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        wrapper.after(probe)
        const iconRect = icon.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        probe.remove()
        return (iconRect.top + iconRect.bottom - probeRect.top - probeRect.bottom) / 2
      })
      expect(Math.abs(paragraphIcon), `${name} paragraph icon`).toBeLessThan(0.75)

      await page.goto(origin + '/this-page-does-not-exist-xyz')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      await page.evaluate(() => document.fonts.ready)
      const notFoundEmoji = await page.evaluate(() => {
        const emoji = document.querySelector('.ina-emoji')
        if (!emoji) throw new Error('Missing not-found emoji')
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        emoji.after(probe)
        const emojiRect = emoji.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        probe.remove()
        return (emojiRect.top + emojiRect.bottom - probeRect.top - probeRect.bottom) / 2
      })
      expect(Math.abs(notFoundEmoji), `${name} not-found emoji`).toBeLessThan(0.75)
    } finally {
      await context.close()
    }
  }
})

test('favicons, external link markers and manual copy buttons keep spacing and alignment', async () => {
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
      await context.addInitScript(() => {
        localStorage.setItem('preference-favicons', 'on')
      })
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin + '/websites')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      await page.evaluate(() => document.fonts.ready)
      await page.locator('.wotaku-doc .wk-favicon').first().waitFor({
        state: 'attached'
      })

      const favicon = await page.evaluate((label) => {
        const icons = [
          ...document.querySelectorAll<HTMLElement>('.wotaku-doc .wk-favicon')
        ]
        const icon = icons.find((el) => el.getBoundingClientRect().width > 0) ?? icons[0]
        if (!icon) throw new Error(`Missing favicon on ${label}`)
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        icon.after(probe)
        const iconRect = icon.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        const styles = getComputedStyle(icon)
        probe.remove()
        return {
          delta: (iconRect.top + iconRect.bottom - probeRect.top - probeRect.bottom) / 2,
          marginLeft: styles.marginLeft,
          marginRight: styles.marginRight
        }
      }, name)
      expect(Math.abs(favicon.delta), `${name} favicon`).toBeLessThan(0.75)
      expect(parseFloat(favicon.marginLeft)).toBeGreaterThan(0)
      expect(parseFloat(favicon.marginRight)).toBeGreaterThan(0)

      const faviconImage = await page.evaluate(() => {
        const host = document.createElement('p')
        host.style.cssText = 'margin:0;font-size:14px;line-height:21.7px;'
        const image = document.createElement('img')
        image.className = 'wk-favicon'
        image.alt = ''
        image.width = 14
        image.height = 14
        image.src =
          'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
        host.append(image)
        document.body.append(host)
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        image.after(probe)
        const imageRect = image.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        const styles = getComputedStyle(image)
        const marginLeft = styles.marginLeft
        const marginRight = styles.marginRight
        host.remove()
        return {
          delta:
            (imageRect.top + imageRect.bottom - probeRect.top - probeRect.bottom) / 2,
          marginLeft,
          marginRight
        }
      })
      expect(Math.abs(faviconImage.delta), `${name} favicon image`).toBeLessThan(0.75)
      expect(parseFloat(faviconImage.marginLeft)).toBeGreaterThan(0)
      expect(parseFloat(faviconImage.marginRight)).toBeGreaterThan(0)

      const faviconFallback = await page.evaluate(() => {
        const host = document.createElement('p')
        host.style.cssText = 'margin:0;font-size:14px;line-height:21.7px;'
        const icon = document.createElement('span')
        icon.className = 'wk-favicon wk-favicon-fallback i-hugeicons:globe-02'
        host.append(icon)
        document.body.append(host)
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        icon.after(probe)
        const iconRect = icon.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        const styles = getComputedStyle(icon)
        const marginLeft = styles.marginLeft
        const marginRight = styles.marginRight
        const position = styles.position
        const top = styles.top
        host.remove()
        return {
          delta: (iconRect.top + iconRect.bottom - probeRect.top - probeRect.bottom) / 2,
          marginLeft,
          marginRight,
          position,
          top
        }
      })
      expect(Math.abs(faviconFallback.delta), `${name} fallback favicon`).toBeLessThan(
        0.75
      )
      expect(parseFloat(faviconFallback.marginLeft)).toBeGreaterThan(0)
      expect(parseFloat(faviconFallback.marginRight)).toBeGreaterThan(0)
      expect(faviconFallback.position).toBe('static')
      expect(faviconFallback.top).toBe('auto')

      const external = await page.evaluate(() => {
        const host = document.createElement('p')
        host.style.cssText = 'margin:0;font-size:14px;line-height:21.7px;'
        const link = document.createElement('a')
        link.className = 'wotaku-external-link-icon'
        link.href = 'https://example.com/'
        link.textContent = 'External'
        host.append(link)
        document.body.append(host)
        const styles = getComputedStyle(link, '::after')
        const result = {
          verticalAlign: styles.verticalAlign,
          marginLeft: styles.marginLeft,
          marginTop: styles.marginTop,
          width: styles.width,
          height: styles.height
        }
        host.remove()
        return result
      })
      expect(external).toEqual({
        verticalAlign: 'middle',
        marginLeft: '4px',
        marginTop: '0px',
        width: '11px',
        height: '11px'
      })

      const manual = await page.evaluate(() => {
        const host = document.createElement('p')
        host.style.cssText = 'margin:0;font-size:14px;line-height:21.7px;'
        host.append(document.createTextNode('Copy '))
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'manual-copy-btn'
        const icon = document.createElement('span')
        icon.className = 'i-hugeicons:copy'
        button.append(icon)
        host.append(button)
        document.body.append(host)
        const probe = document.createElement('span')
        probe.style.cssText =
          'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
        button.after(probe)
        const iconRect = icon.getBoundingClientRect()
        const probeRect = probe.getBoundingClientRect()
        const marginLeft = getComputedStyle(button).marginLeft
        host.remove()
        return {
          delta: (iconRect.top + iconRect.bottom - probeRect.top - probeRect.bottom) / 2,
          marginLeft
        }
      })
      expect(Math.abs(manual.delta), `${name} manual copy`).toBeLessThan(0.75)
      expect(manual.marginLeft).toBe('4px')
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
      expect(await elscione.getByRole('img', { name: 'Alternative' }).count()).toBe(1)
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
    await expect.poll(clipboard).toBe(`${origin}/misc?t=anime`)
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
    await expect.poll(clipboard).toBe(`${origin}/misc#database`)
    await expect
      .poll(() => trigger.evaluate((el) => el === document.activeElement))
      .toBe(true)

    const shareRowTrigger = root
      .locator('.section-menu-item')
      .filter({ hasText: /^Share Row$/ })
    const rowDrawer = card('Share Row')
    const moreRowDrawer = card('The More You Know')
    await trigger.tap()
    await root.waitFor()
    await shareRowTrigger.tap()
    await rowDrawer.waitFor()
    expect(await root.isVisible()).toBe(true)
    expect(await shareRowTrigger.getAttribute('aria-expanded')).toBe('true')
    expect(
      await rowDrawer.locator('.section-menu-group-label').allTextContents()
    ).toEqual(['General'])
    expect(await rowDrawer.locator('.section-menu-item').allTextContents()).toEqual([
      'The More You Know',
      'Anime',
      'Manga',
      'Production',
      'Events'
    ])
    expect(
      await rowDrawer
        .locator('.section-menu-group-label [class~="i-hugeicons:panel-top"]')
        .count()
    ).toBe(0)
    const moreRowTrigger = rowDrawer
      .locator('.section-menu-item')
      .filter({ hasText: /^The More You Know$/ })
    expect(
      await moreRowTrigger.locator('[class~="i-hugeicons:square-chevron-right"]').count()
    ).toBe(1)
    await moreRowTrigger.tap()
    await moreRowDrawer.waitFor()
    expect(await rowDrawer.isVisible()).toBe(true)
    expect(await moreRowTrigger.getAttribute('aria-expanded')).toBe('true')
    await moreRowDrawer
      .locator('.section-menu-item')
      .filter({ hasText: /^AniList$/ })
      .first()
      .tap()
    await moreRowDrawer.waitFor({ state: 'hidden' })
    await rowDrawer.waitFor({ state: 'hidden' })
    await root.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe(`${origin}/misc?t=general&c=the-more-you-know&tb=anilist`)
    await expect
      .poll(() => trigger.evaluate((el) => el === document.activeElement))
      .toBe(true)

    const shareListTrigger = root
      .locator('.section-menu-item')
      .filter({ hasText: /^Share List Item$/ })
    const listDrawer = card('Share List Item')
    const moreListDrawer = card('More')
    await trigger.tap()
    await root.waitFor()
    await shareListTrigger.tap()
    await listDrawer.waitFor()
    expect(await root.isVisible()).toBe(true)
    expect(await shareListTrigger.getAttribute('aria-expanded')).toBe('true')
    await expect
      .poll(() => listDrawer.locator('.section-menu-group-label').allTextContents())
      .toEqual(['General'])
    await expect
      .poll(() => listDrawer.locator('.section-menu-item').allTextContents())
      .toEqual(['General', 'More', 'Others', 'Novels', 'Related resources'])
    const moreListTrigger = listDrawer
      .locator('.section-menu-item')
      .filter({ hasText: /^More$/ })
    await moreListTrigger.tap()
    await moreListDrawer.waitFor()
    expect(await listDrawer.isVisible()).toBe(true)
    expect(await moreListTrigger.getAttribute('aria-expanded')).toBe('true')
    await moreListDrawer
      .locator('.section-menu-item')
      .filter({ hasText: /^Anime News Network$/ })
      .tap()
    await moreListDrawer.waitFor({ state: 'hidden' })
    await listDrawer.waitFor({ state: 'hidden' })
    await root.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe(`${origin}/misc?t=general&c=more&li=anime-news-network`)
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
    await expect.poll(clipboard).toBe(`${origin}/guides/tech/adblock#general`)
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
    await expect.poll(clipboard).toBe(`${origin}/guides/tech/adblock?t=cloud-dns`)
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
      .toBe(`${origin}/guides/tech/adblock?t=cloud-dns&c=extra-dns-info`)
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
        `${origin}/guides/anime/discrip?c=what-s-the-best-place-to-get-discs#online-retailer`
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
    await expect.poll(clipboard).toBe(`${origin}/glossary/manga?t=artist-side`)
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
    await expect.poll(clipboard).toBe(`${origin}/misc?t=general`)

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
    await expect.poll(clipboard).toBe(`${origin}/misc?t=general&c=the-more-you-know`)

    // H2-direct collapsibles use the section H2.
    await databaseTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Collapsibles', exact: true }).click()
    await submenu.waitFor()
    await submenu
      .getByRole('menuitem', { name: 'Related resources', exact: true })
      .click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe(`${origin}/misc?c=related-resources`)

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
    await expect.poll(clipboard).toBe(`${origin}/misc?t=retro-archives-blogs&c=twitter`)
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
    await expect.poll(clipboard).toBe(`${origin}/guides/tech/adblock?t=outer-a,inner-b`)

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
      .toBe(`${origin}/guides/tech/adblock?t=outer-a,inner-a#synthetic-subsection`)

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
    await expect.poll(clipboard).toBe(`${origin}/guides/tech/adblock#general`)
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
      const toggle = [...document.querySelectorAll<HTMLElement>('.dt-more-toggle')].find(
        (element) => {
          const scroll = element
            .closest<HTMLElement>('.dt-shell')
            ?.querySelector<HTMLElement>('.dt-scroll')
          return scroll && scroll.scrollWidth > scroll.clientWidth + 100
        }
      )
      if (!toggle) throw new Error('No wide expandable table found')
      const scroll = toggle
        .closest<HTMLElement>('.dt-shell')!
        .querySelector<HTMLElement>('.dt-scroll')!
      toggle.scrollIntoView({ block: 'center' })
      scroll.scrollLeft = 0
      toggle.setAttribute('data-test-table-more', '')
    })

    const toggle = page.locator('[data-test-table-more]')
    const before = await toggle.evaluate((element) => {
      const scroll = element
        .closest<HTMLElement>('.dt-shell')!
        .querySelector<HTMLElement>('.dt-scroll')!
      const rect = element.getBoundingClientRect()
      return {
        pageY: scrollY,
        scrollLeft: scroll.scrollLeft,
        centerY: rect.top + rect.height / 2
      }
    })
    expect(before.scrollLeft).toBe(0)

    const stickyCenters = await toggle.evaluate((element) => {
      const scroll = element
        .closest<HTMLElement>('.dt-shell')!
        .querySelector<HTMLElement>('.dt-scroll')!
      const scrollerRect = scroll.getBoundingClientRect()
      const max = scroll.scrollWidth - scroll.clientWidth
      const samples = [0, max / 2, max].map((scrollLeft) => {
        scroll.scrollLeft = scrollLeft
        const rect = element.getBoundingClientRect()
        return {
          scrollLeft,
          left: rect.left,
          right: rect.right,
          center: rect.left + rect.width / 2,
          scrollerCenter: scrollerRect.left + scrollerRect.width / 2
        }
      })
      scroll.scrollLeft = 0
      return samples
    })
    for (const sample of stickyCenters) {
      expect(Math.abs(sample.center - sample.scrollerCenter)).toBeLessThanOrEqual(1)
    }

    const width = page.viewportSize()!.width
    await page.touchscreen.tap(width / 2, before.centerY)
    await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('true')

    const expanded = await toggle.evaluate((element) => {
      const scroll = element
        .closest<HTMLElement>('.dt-shell')!
        .querySelector<HTMLElement>('.dt-scroll')!
      const section = document.getElementById(element.getAttribute('aria-controls')!)!
      const rows = [...section.querySelectorAll<HTMLElement>('.dt-row')]
      const icon = element.querySelector<HTMLElement>('.dt-more-icon')!
      return {
        pageY: scrollY,
        scrollLeft: scroll.scrollLeft,
        hiddenCount: rows.filter((row) => row.classList.contains('dt-row-hidden')).length,
        rowDisplay: getComputedStyle(rows[0]!).display,
        iconTransform: getComputedStyle(icon).transform,
        label: element.querySelector('.dt-more-label')!.textContent!.trim()
      }
    })
    expect(expanded.pageY).toBe(before.pageY)
    expect(expanded.scrollLeft).toBe(0)
    expect(expanded.hiddenCount).toBe(0)
    expect(expanded.rowDisplay).toBe('table-row')
    expect(expanded.iconTransform).toContain('-1')
    expect(expanded.label).toBe('Show less')

    const collapsedCenterY = await toggle.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      return rect.top + rect.height / 2
    })
    await page.touchscreen.tap(width / 2, collapsedCenterY)
    await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('false')
    const collapsed = await toggle.evaluate((element) => {
      const scroll = element
        .closest<HTMLElement>('.dt-shell')!
        .querySelector<HTMLElement>('.dt-scroll')!
      const section = document.getElementById(element.getAttribute('aria-controls')!)!
      const rows = [...section.querySelectorAll<HTMLElement>('.dt-row')]
      return {
        pageY: scrollY,
        scrollLeft: scroll.scrollLeft,
        hiddenDisplays: rows.map((row) =>
          row.classList.contains('dt-row-hidden')
            ? getComputedStyle(row).visibility
            : 'visible'
        ),
        iconTransform: getComputedStyle(element.querySelector('.dt-more-icon')!).transform
      }
    })
    expect(collapsed.pageY).toBe(before.pageY)
    expect(collapsed.scrollLeft).toBe(0)
    expect(collapsed.hiddenDisplays.length).toBeGreaterThan(0)
    expect(collapsed.hiddenDisplays.every((display) => display === 'collapse')).toBe(true)
    expect(collapsed.iconTransform).not.toContain('-1')

    // Restore scroll position captured before a focus-induced shift.
    const preservedScrollLeft = await toggle.evaluate(async (element) => {
      const scroll = element
        .closest<HTMLElement>('.dt-shell')!
        .querySelector<HTMLElement>('.dt-scroll')!
      scroll.scrollLeft = 0
      element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      scroll.scrollLeft = scroll.scrollWidth - scroll.clientWidth
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))
      )
      return scroll.scrollLeft
    })
    expect(preservedScrollLeft).toBe(0)
    await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('true')
  } finally {
    await context.close()
  }
})

test('opening a table <more> section keeps column widths stable', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    const shell = page
      .locator('.dt-shell')
      .filter({ has: page.locator('.dt-more-toggle') })
      .first()
    await shell.waitFor()
    const widths = () =>
      shell
        .locator('.dt-table')
        .evaluate((table) =>
          [...table.querySelectorAll<HTMLTableCellElement>('thead th')].map((cell) =>
            Math.round(cell.getBoundingClientRect().width)
          )
        )
    const collapsedWidths = await widths()
    const hiddenState = await shell
      .locator('.dt-row-hidden')
      .first()
      .evaluate((row) => ({
        visibility: getComputedStyle(row).visibility,
        height: row.getBoundingClientRect().height
      }))
    expect(hiddenState).toEqual({ visibility: 'collapse', height: 0 })
    expect(
      await shell.locator('.dt-table').evaluate((table) => ({
        locked: table.classList.contains('dt-width-locked'),
        layout: getComputedStyle(table).tableLayout,
        cols: table.querySelectorAll(':scope > colgroup > col').length
      }))
    ).toEqual({ locked: true, layout: 'fixed', cols: 6 })

    // Emulate collapse removing rows from layout.
    await page.addStyleTag({
      content: '.dt-shell .dt-table .dt-row-hidden { display: none !important; }'
    })
    expect(await widths()).toEqual(collapsedWidths)

    await shell.locator('.dt-more-toggle').first().click()
    await expect
      .poll(() => shell.locator('.dt-more-toggle').first().getAttribute('aria-expanded'))
      .toBe('true')
    expect(await widths()).toEqual(collapsedWidths)
  } finally {
    await context.close()
  }
})

test('DataTable styling, row highlight and overflow fades work', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 852 },
    reducedMotion: 'reduce'
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    await page.evaluate(() => document.fonts.ready)
    const shellIndex = await page.locator('.dt-shell').evaluateAll((shells) =>
      shells.findIndex((root) => {
        const scroller = root.querySelector<HTMLElement>('.dt-scroll')
        return scroller ? scroller.scrollWidth > scroller.clientWidth + 10 : false
      })
    )
    expect(shellIndex).toBeGreaterThanOrEqual(0)
    const shell = page.locator('.dt-shell').nth(shellIndex)
    await shell.waitFor()

    const style = await shell.evaluate((root) => {
      const viewport = root.querySelector<HTMLElement>('.dt-viewport')!
      const scroller = root.querySelector<HTMLElement>('.dt-scroll')!
      const table = root.querySelector<HTMLTableElement>('.dt-table')!
      const firstRow = table.querySelector<HTMLTableRowElement>('tbody .dt-row')!
      const secondRow = firstRow.nextElementSibling as HTMLTableRowElement
      const cells = [
        ...table.querySelectorAll<HTMLTableCellElement>('tbody td, tbody th')
      ]
      const firstCells = [...firstRow.children] as HTMLTableCellElement[]
      const secondCells = [...secondRow.children] as HTMLTableCellElement[]
      const shellRect = root.getBoundingClientRect()
      const viewportRect = viewport.getBoundingClientRect()
      const scrollerStyle = getComputedStyle(scroller)

      const headerWidths = [
        ...table.querySelectorAll<HTMLTableCellElement>('thead th')
      ].map((cell) => cell.getBoundingClientRect().width)

      return {
        radius: parseFloat(getComputedStyle(root).borderRadius),
        borderWidth: getComputedStyle(root).borderTopWidth,
        borderColor: getComputedStyle(root).borderTopColor,
        viewportOverflow: getComputedStyle(viewport).overflow,
        tableLayout: getComputedStyle(table).tableLayout,
        hasMore: Boolean(root.querySelector('.dt-more-toggle')),
        headerWidths,
        cellBorder: getComputedStyle(firstCells[0]!).borderTopWidth,
        cellBorderBottom: getComputedStyle(firstCells[0]!).borderBottomWidth,
        cellBorderLeft: getComputedStyle(firstCells[0]!).borderLeftWidth,
        cellBorderRight: getComputedStyle(firstCells[0]!).borderRightWidth,
        rowBorder: getComputedStyle(firstRow).borderTopWidth,
        firstRowBg: getComputedStyle(firstCells[0]!).backgroundColor,
        secondRowBg: getComputedStyle(secondCells[0]!).backgroundColor,
        scrollerLeft: scrollerStyle.overflowX,
        overscrollX: scrollerStyle.overscrollBehaviorX,
        overscrollY: scrollerStyle.overscrollBehaviorY,
        bounds: {
          within:
            shellRect.left <= viewportRect.left + 0.5 &&
            shellRect.right >= viewportRect.right - 0.5,
          widthOk:
            table.getBoundingClientRect().right <=
            scroller.getBoundingClientRect().right + scroller.scrollWidth
        },
        cellCount: cells.length
      }
    })

    expect(style.radius).toBeGreaterThanOrEqual(10)
    expect(style.borderWidth).toBe('1px')
    expect(style.borderColor).toBeTruthy()
    expect(style.viewportOverflow).toBe('clip')
    expect(style.tableLayout).toBe(style.hasMore ? 'fixed' : 'auto')
    expect(style.headerWidths.length).toBeGreaterThan(1)
    expect(
      new Set(style.headerWidths.map((width) => Math.round(width))).size
    ).toBeGreaterThan(1)
    expect(style.cellBorder).toBe('0px')
    expect(style.cellBorderLeft).toBe('0px')
    expect(style.cellBorderRight).toBe('0px')
    expect(style.cellBorderBottom).not.toBe('0px')
    expect(style.rowBorder).toBe('0px')
    expect(style.firstRowBg).toBe(style.secondRowBg)
    expect(style.cellCount).toBeGreaterThan(0)
    expect(style.scrollerLeft).toBe('auto')
    expect(style.overscrollX).toBe('none')
    expect(style.overscrollY).toBe('auto')

    const overflow = await shell.evaluate((root) => {
      const scroller = root.querySelector<HTMLElement>('.dt-scroll')!
      scroller.scrollLeft = 0
      scroller.dispatchEvent(new Event('scroll'))
      return {
        overflows: scroller.scrollWidth > scroller.clientWidth + 10,
        rightVisible: root
          .querySelector('.dt-fade-right')!
          .classList.contains('is-visible'),
        leftFadeCount: root.querySelectorAll('.dt-fade-left').length,
        rightBackground: getComputedStyle(root.querySelector('.dt-fade-right')!)
          .backgroundImage,
        rightArrowCount: root.querySelectorAll('.dt-fade-right .dt-fade-icon').length
      }
    })
    expect(overflow.overflows).toBe(true)
    expect(overflow.rightVisible).toBe(true)
    expect(overflow.leftFadeCount).toBe(0)
    expect(overflow.rightBackground).toContain('gradient')
    expect(overflow.rightArrowCount).toBe(1)

    const scrollHints = await shell.evaluate(async (root) => {
      const scroller = root.querySelector<HTMLElement>('.dt-scroll')!
      const max = scroller.scrollWidth - scroller.clientWidth
      const sample = async (ratio: number) => {
        scroller.scrollLeft = max * ratio
        scroller.dispatchEvent(new Event('scroll'))
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
        return root.querySelector('.dt-fade-right')!.classList.contains('is-visible')
      }
      return {
        nearStart: await sample(0.05),
        pastHint: await sample(0.15),
        atEnd: await sample(1),
        backToStart: await sample(0)
      }
    })
    expect(scrollHints).toEqual({
      nearStart: true,
      pastHint: false,
      atEnd: false,
      backToStart: false
    })

    await shell.evaluate((root) => {
      const scroller = root.querySelector<HTMLElement>('.dt-scroll')!
      scroller.scrollLeft = 0
    })

    const firstRow = shell.locator('tbody .dt-row').first()
    const secondColumnCell = firstRow.locator('td[data-col="1"]').first()
    await secondColumnCell.scrollIntoViewIfNeeded()
    const box = await secondColumnCell.boundingBox()
    expect(box).toBeTruthy()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)

    const highlight = await shell.evaluate((root) => {
      const active = [
        ...root.querySelectorAll<HTMLElement>('td.dt-row-active, th.dt-row-active')
      ]
      const inactive = [
        ...root.querySelectorAll<HTMLElement>(
          'td:not(.dt-row-active), th:not(.dt-row-active)'
        )
      ]
      const activeRow = active[0]?.closest('tr')
      return {
        activeCount: active.length,
        activeBg: active[0] ? getComputedStyle(active[0]).backgroundColor : '',
        inactiveBg: inactive[0] ? getComputedStyle(inactive[0]).backgroundColor : '',
        activeRows: active.map((cell) =>
          cell.closest('tr')?.getAttribute('data-row-index')
        ),
        activeRowHover: activeRow?.classList.contains('dt-row-hover') ?? false,
        columnHighlights: root.querySelectorAll('.dt-col-active').length
      }
    })
    expect(highlight.activeCount).toBeGreaterThan(1)
    expect(highlight.activeRows.every((row) => row === '0')).toBe(true)
    expect(highlight.activeRowHover).toBe(true)
    expect(highlight.activeBg).not.toBe('rgba(0, 0, 0, 0)')
    expect(highlight.activeBg).not.toBe(highlight.inactiveBg)
    expect(highlight.columnHighlights).toBe(0)
    expect(await shell.locator('.dt-row-link, .dt-cell-action').count()).toBe(0)
  } finally {
    await context.close()
  }
})

test('DataTable header sticks to the viewport top until the table ends', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    await page.evaluate(() => document.fonts.ready)

    const shell = page.locator('.dt-shell').first()
    await shell.waitFor()

    const tableTop = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.dt-shell')!
      return window.scrollY + root.getBoundingClientRect().top
    })
    const tableHeight = await shell.evaluate(
      (root) => root.getBoundingClientRect().height
    )

    const initial = await shell.evaluate((root) => {
      const table = root.querySelector<HTMLTableElement>('.dt-table')!
      const sticky = root.querySelector<HTMLTableElement>('.dt-sticky-table')!
      const head = root.querySelector<HTMLElement>('.dt-sticky-head')!
      const originalCells = [
        ...table.querySelectorAll<HTMLTableCellElement>(':scope > thead th')
      ]
      const stickyCells = [
        ...sticky.querySelectorAll<HTMLTableCellElement>(':scope > thead th')
      ]

      return {
        active: root.classList.contains('dt-sticky-active'),
        visibility: getComputedStyle(head).visibility,
        stickyInert: head.inert,
        originalTheadInert: table.querySelector('thead')!.inert,
        headerCells: originalCells.length,
        stickyCells: stickyCells.length,
        maxWidthDelta: Math.max(
          ...originalCells.map((cell, index) =>
            Math.abs(
              cell.getBoundingClientRect().width -
                stickyCells[index]!.getBoundingClientRect().width
            )
          )
        ),
        maxLeftDelta: Math.max(
          ...originalCells.map((cell, index) =>
            Math.abs(
              cell.getBoundingClientRect().left -
                stickyCells[index]!.getBoundingClientRect().left
            )
          )
        )
      }
    })

    expect(initial.active).toBe(false)
    expect(initial.visibility).toBe('hidden')
    expect(initial.stickyInert).toBe(true)
    expect(initial.originalTheadInert).toBe(false)
    expect(initial.stickyCells).toBe(initial.headerCells)
    expect(initial.headerCells).toBeGreaterThan(1)
    expect(initial.maxWidthDelta).toBeLessThan(1)
    expect(initial.maxLeftDelta).toBeLessThan(1)

    await page.evaluate((top) => window.scrollTo(0, top + 100), tableTop)
    await page.waitForFunction(() =>
      document
        .querySelector<HTMLElement>('.dt-shell')
        ?.classList.contains('dt-sticky-active')
    )
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
    )

    const stuck = await shell.evaluate(async (root) => {
      const table = root.querySelector<HTMLTableElement>('.dt-table')!
      const sticky = root.querySelector<HTMLTableElement>('.dt-sticky-table')!
      const head = root.querySelector<HTMLElement>('.dt-sticky-head')!
      const scroller = root.querySelector<HTMLElement>('.dt-scroll')!
      const originalCells = [
        ...table.querySelectorAll<HTMLTableCellElement>(':scope > thead th')
      ]
      const stickyCells = [
        ...sticky.querySelectorAll<HTMLTableCellElement>(':scope > thead th')
      ]
      const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth)
      const scrollPositions = [0, Math.min(80, maxScroll), maxScroll]
      const samples = []

      for (const scrollLeft of scrollPositions) {
        scroller.scrollLeft = scrollLeft
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
        samples.push({
          scrollLeft: scroller.scrollLeft,
          maxLeftDelta: Math.max(
            ...originalCells.map((cell, index) =>
              Math.abs(
                cell.getBoundingClientRect().left -
                  stickyCells[index]!.getBoundingClientRect().left
              )
            )
          )
        })
      }

      return {
        active: root.classList.contains('dt-sticky-active'),
        visibility: getComputedStyle(head).visibility,
        stickyInert: head.inert,
        originalTheadInert: table.querySelector('thead')!.inert,
        headTop: head.getBoundingClientRect().top,
        animationTimeline:
          getComputedStyle(sticky).getPropertyValue('animation-timeline'),
        stickyInlineTransform: sticky.style.transform,
        maxWidthDelta: Math.max(
          ...originalCells.map((cell, index) =>
            Math.abs(
              cell.getBoundingClientRect().width -
                stickyCells[index]!.getBoundingClientRect().width
            )
          )
        ),
        samples
      }
    })

    expect(stuck.active).toBe(true)
    expect(stuck.visibility).toBe('visible')
    expect(stuck.stickyInert).toBe(false)
    expect(stuck.originalTheadInert).toBe(true)
    expect(Math.abs(stuck.headTop)).toBeLessThanOrEqual(0.5)
    expect(stuck.animationTimeline).toBe('--dt-sticky-scroll')
    expect(stuck.stickyInlineTransform).toBe('')
    expect(stuck.maxWidthDelta).toBeLessThan(1)
    for (const sample of stuck.samples) {
      expect(
        sample.maxLeftDelta,
        `Sticky header at scrollLeft ${sample.scrollLeft}`
      ).toBeLessThan(1)
    }

    await page.evaluate(({ top, height }) => window.scrollTo(0, top + height - 20), {
      top: tableTop,
      height: tableHeight
    })
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
    )

    const ending = await shell.evaluate((root) => {
      const head = root.querySelector<HTMLElement>('.dt-sticky-head')!
      const shellRect = root.getBoundingClientRect()
      const headRect = head.getBoundingClientRect()

      return {
        active: root.classList.contains('dt-sticky-active'),
        headTop: headRect.top,
        headBottom: headRect.bottom,
        shellBottom: shellRect.bottom
      }
    })

    expect(ending.active).toBe(true)
    expect(ending.headTop).toBeLessThan(0)
    expect(ending.headBottom).toBeLessThanOrEqual(ending.shellBottom + 0.5)

    await page.evaluate(({ top, height }) => window.scrollTo(0, top + height + 120), {
      top: tableTop,
      height: tableHeight
    })
    await page.waitForFunction(
      () =>
        !document
          .querySelector<HTMLElement>('.dt-shell')
          ?.classList.contains('dt-sticky-active')
    )

    const past = await shell.evaluate((root) => {
      const table = root.querySelector<HTMLTableElement>('.dt-table')!
      const head = root.querySelector<HTMLElement>('.dt-sticky-head')!

      return {
        active: root.classList.contains('dt-sticky-active'),
        visibility: getComputedStyle(head).visibility,
        stickyInert: head.inert,
        originalTheadInert: table.querySelector('thead')!.inert
      }
    })

    expect(past.active).toBe(false)
    expect(past.visibility).toBe('hidden')
    expect(past.stickyInert).toBe(true)
    expect(past.originalTheadInert).toBe(false)
  } finally {
    await context.close()
  }
})

test('DataTable keeps rowspan columns content-sized', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )

    const regular = await page
      .locator('.dt-table:not(.dt-table-rowspan)')
      .first()
      .evaluate((table) => ({
        layout: getComputedStyle(table).tableLayout,
        hasMore: Boolean(table.closest('.dt-shell')?.querySelector('.dt-more-toggle')),
        widths: [...table.querySelectorAll<HTMLTableCellElement>('thead th')].map(
          (cell) => cell.getBoundingClientRect().width
        )
      }))
    expect(regular.layout).toBe(regular.hasMore ? 'fixed' : 'auto')
    expect(
      new Set(regular.widths.map((width) => Math.round(width))).size
    ).toBeGreaterThan(1)

    const rowspan = await page
      .locator('.dt-table-rowspan')
      .first()
      .evaluate((table) => {
        const scroller = table.closest<HTMLElement>('.dt-scroll')!
        const headers = [...table.querySelectorAll<HTMLTableCellElement>('thead th')]
        const rowspanCell = table.querySelector<HTMLTableCellElement>(
          'tbody td[rowspan], tbody th[rowspan]'
        )!
        return {
          layout: getComputedStyle(table).tableLayout,
          whiteSpace: getComputedStyle(rowspanCell).whiteSpace,
          widths: headers.map((cell) => cell.getBoundingClientRect().width),
          rowspanPaddingLeft: parseFloat(getComputedStyle(rowspanCell).paddingLeft),
          fitsContainer: table.getBoundingClientRect().width <= scroller.clientWidth + 1
        }
      })
    expect(rowspan.layout).toBe('auto')
    expect(rowspan.whiteSpace).toBe('nowrap')
    expect(rowspan.fitsContainer).toBe(true)
    expect(rowspan.widths.length).toBeGreaterThan(1)
    expect(Math.max(...rowspan.widths) - Math.min(...rowspan.widths)).toBeGreaterThan(1)
    expect(rowspan.widths[0]!).toBeLessThan(rowspan.widths[1]!)
    expect(rowspan.rowspanPaddingLeft).toBe(14)
  } finally {
    await context.close()
  }
})

test('compact table preference narrows tables across all UI ranges', async () => {
  for (const width of [390, 820, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      hasTouch: width < 960,
      isMobile: width < 960,
      reducedMotion: 'reduce'
    })

    try {
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin + '/glossary/general')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      await page.evaluate(() => document.fonts.ready)

      const metrics = () =>
        page
          .locator('.dt-shell')
          .first()
          .evaluate((shell) => {
            const table = shell.querySelector<HTMLTableElement>('.dt-table')!
            const content = shell.closest<HTMLElement>('.content-container')!
            return {
              shellWidth: Math.round(shell.getBoundingClientRect().width),
              tableWidth: Math.round(table.getBoundingClientRect().width),
              contentWidth: Math.round(content.getBoundingClientRect().width),
              compactShell: shell.classList.contains('dt-shell-compact'),
              compactTable: table.classList.contains('dt-table-compact'),
              active: document.documentElement.classList.contains('compact-table')
            }
          })

      const compact = await metrics()
      expect(compact).toMatchObject({
        compactShell: true,
        compactTable: true,
        active: true
      })

      await page.evaluate(() => localStorage.setItem('preference-compact-table', 'off'))
      await page.reload()
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      await page.evaluate(() => document.fonts.ready)

      const normal = await metrics()
      expect(normal).toMatchObject({
        compactShell: false,
        compactTable: false,
        active: false
      })
      expect(Math.abs(normal.shellWidth - normal.contentWidth)).toBeLessThanOrEqual(1)
      expect(compact.shellWidth).toBeLessThan(normal.shellWidth - 20)
      expect(compact.shellWidth).toBeLessThanOrEqual(compact.contentWidth)
      expect(Math.abs(compact.shellWidth - compact.tableWidth)).toBeLessThanOrEqual(2)
    } finally {
      await context.close()
    }
  }
})

test('alternating row colors preference is off by default and stripes DataTable rows when enabled', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    await page.evaluate(() => document.fonts.ready)

    const metrics = () =>
      page.evaluate(() => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--wotaku-c-bg-soft)'
        document.body.append(probe)
        const softBg = getComputedStyle(probe).backgroundColor
        probe.remove()

        const striped = document.querySelector<HTMLElement>(
          '.dt-row-striped > .dt-cell:not([rowspan])'
        )
        const normal = document.querySelector<HTMLElement>(
          '.dt-row:not(.dt-row-striped) > .dt-cell:not([rowspan])'
        )
        const rowspan = document.querySelector<HTMLElement>(
          '.dt-row-striped > .dt-cell[rowspan]'
        )
        const rowspanColumn = document.querySelector<HTMLElement>(
          '.dt-row-striped > .dt-cell.dt-col-rowspan:not([rowspan])'
        )

        return {
          active: document.documentElement.classList.contains('table-striped'),
          stripedBg: striped ? getComputedStyle(striped).backgroundColor : null,
          normalBg: normal ? getComputedStyle(normal).backgroundColor : null,
          rowspanBg: rowspan ? getComputedStyle(rowspan).backgroundColor : null,
          rowspanColumnBg: rowspanColumn
            ? getComputedStyle(rowspanColumn).backgroundColor
            : null,
          softBg,
          stripedRows: document.querySelectorAll('.dt-row-striped').length
        }
      })

    const off = await metrics()
    expect(off.active).toBe(false)
    expect(off.stripedRows).toBeGreaterThan(0)
    expect(off.stripedBg).toBe(off.normalBg)

    await page.evaluate(() => localStorage.setItem('preference-table-striped', 'on'))
    await page.reload()
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    await page.evaluate(() => document.fonts.ready)

    const on = await metrics()
    expect(on.active).toBe(true)
    expect(on.stripedBg).toBe(on.softBg)
    expect(on.normalBg).not.toBe(on.softBg)
    if (on.rowspanBg !== null) expect(on.rowspanBg).not.toBe(on.softBg)
    if (on.rowspanColumnBg !== null) expect(on.rowspanColumnBg).not.toBe(on.softBg)
  } finally {
    await context.close()
  }
})

test('compact tables keep expandable table <more> controls aligned with the scroller', async () => {
  for (const width of [390, 1280]) {
    const modes: Record<
      'on' | 'off',
      Array<{
        compact: boolean
        samples: Array<{
          centerOffset: number
          barWidth: number
          toggleWidth: number
          scrollWidth: number
        }>
      }>
    > = { on: [], off: [] }
    const alignments: Record<'on' | 'off', Array<{ label: string; delta: number }>> = {
      on: [],
      off: []
    }

    for (const compact of ['on', 'off'] as const) {
      const context = await browser.newContext({
        viewport: { width, height: 852 },
        hasTouch: width < 960,
        isMobile: width < 960,
        reducedMotion: 'reduce'
      })

      try {
        await context.addInitScript((value) => {
          localStorage.setItem('preference-compact-table', value)
        }, compact)
        await context.route('https://**', (route) => route.abort())
        const page = await context.newPage()
        await page.goto(origin + '/websites')
        await page.waitForFunction(
          () => !document.documentElement.classList.contains('mobile-navigation-pending')
        )
        await page.evaluate(() => document.fonts.ready)
        await page.waitForFunction(() => {
          const toggle = document.querySelector<HTMLElement>('.dt-more-toggle')
          const shell = toggle?.closest<HTMLElement>('.dt-shell')
          return Boolean(shell?.style.getPropertyValue('--dt-more-width'))
        })
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
            })
        )

        modes[compact] = await page.locator('.dt-shell').evaluateAll((shells) =>
          shells.flatMap((shell) => {
            const scroll = shell.querySelector<HTMLElement>('.dt-scroll')
            const bar = shell.querySelector<HTMLElement>('.dt-more-bar')
            const toggle = shell.querySelector<HTMLElement>('.dt-more-toggle')

            if (!scroll || !bar || !toggle) return []

            const max = Math.max(0, scroll.scrollWidth - scroll.clientWidth)
            const scrollRect = scroll.getBoundingClientRect()
            const scrollCenter = scrollRect.left + scrollRect.width / 2
            const samples = [0, max / 2, max].map((scrollLeft) => {
              scroll.scrollLeft = scrollLeft
              const barRect = bar.getBoundingClientRect()
              const toggleRect = toggle.getBoundingClientRect()
              return {
                centerOffset: Math.abs(
                  toggleRect.left + toggleRect.width / 2 - scrollCenter
                ),
                barWidth: barRect.width,
                toggleWidth: toggleRect.width,
                scrollWidth: scrollRect.width
              }
            })
            scroll.scrollLeft = 0

            return [
              {
                compact: shell.classList.contains('dt-shell-compact'),
                samples
              }
            ]
          })
        )
        alignments[compact].push(
          ...(await page.evaluate(() => {
            const targets: Array<[string, string, string]> = [
              [
                'header info',
                '.dt-table thead th .v-popper button > span, .dt-table thead th .tooltip-mobile button > span',
                '.v-popper, .tooltip-mobile'
              ],
              ['header refresh', '.library-refresh > span', '.library-refresh'],
              ['mirror', '.mirror-btn > *', '.mirror-wrapper'],
              [
                'cell info',
                '.dt-table td .v-popper button > span, .dt-table td .tooltip-mobile button > span',
                '.v-popper, .tooltip-mobile'
              ],
              [
                'direct mirror',
                'a[href="https://reindex.to"] .icon-tip > *',
                'a[href="https://reindex.to"]'
              ],
              [
                'emoji tip',
                '.dt-table td .icon-tip[data-tip]:not(button) > span',
                '.icon-tip'
              ]
            ]
            return targets.map(([label, targetSelector, anchorSelector]) => {
              const target = document.querySelector(targetSelector)
              const anchor = target?.closest(anchorSelector)
              if (!target || !anchor) throw new Error(`Missing ${label} control`)
              const probe = document.createElement('span')
              probe.style.cssText =
                'display:inline-block;width:0;height:1em;vertical-align:middle;pointer-events:none;'
              anchor.after(probe)
              const targetRect = target.getBoundingClientRect()
              const probeRect = probe.getBoundingClientRect()
              probe.remove()
              return {
                label,
                delta:
                  (targetRect.top +
                    targetRect.bottom -
                    probeRect.top -
                    probeRect.bottom) /
                  2
              }
            })
          }))
        )
      } finally {
        await context.close()
      }
    }

    expect(modes.on.length).toBeGreaterThan(0)
    expect(modes.on.length).toBe(modes.off.length)
    for (const compact of ['on', 'off'] as const) {
      expect(alignments[compact].length).toBeGreaterThan(0)
      for (const { label, delta } of alignments[compact]) {
        expect(Math.abs(delta), `${compact} ${label}`).toBeLessThan(0.75)
      }
    }

    for (const compact of ['on', 'off'] as const) {
      for (const table of modes[compact]) {
        expect(table.compact).toBe(compact === 'on')

        for (const sample of table.samples) {
          expect(sample.centerOffset).toBeLessThanOrEqual(1)
          expect(Math.abs(sample.barWidth - sample.scrollWidth)).toBeLessThanOrEqual(1)
          expect(Math.abs(sample.toggleWidth - sample.scrollWidth)).toBeLessThanOrEqual(1)
        }
      }
    }

    modes.on.forEach((table, tableIndex) => {
      const normal = modes.off[tableIndex]!

      table.samples.forEach((sample, sampleIndex) => {
        const original = normal.samples[sampleIndex]!
        expect(Math.abs(sample.barWidth - original.barWidth)).toBeLessThanOrEqual(1)
        expect(Math.abs(sample.toggleWidth - original.toggleWidth)).toBeLessThanOrEqual(1)
        expect(Math.abs(sample.centerOffset - original.centerOffset)).toBeLessThanOrEqual(
          1
        )
      })
    })
  }
})

test('section menu shares table rows across tabs, collapsibles and <more> sections', async () => {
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
    const rowSubmenu = () => submenu.last()
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText())

    await page.goto(origin + '/websites')
    await ready()
    expect(await page.locator('.dt-row-link').count()).toBe(0)

    await page
      .getByRole('button', { name: 'Section actions for Anime', exact: true })
      .click()
    await menu.waitFor()
    const shareRow = menu.getByRole('menuitem', { name: 'Share Row', exact: true })
    expect(await shareRow.isVisible()).toBe(true)
    expect(
      await shareRow.locator('[class~="i-hugeicons:table-properties"]').count()
    ).toBe(1)
    await shareRow.click()
    await submenu.first().waitFor()
    await expect
      .poll(() => submenu.first().getByRole('menuitem').allTextContents())
      .toEqual(['Online', 'Download', 'Legal', 'Others'])
    expect(await submenu.first().locator('.section-menu-group-label').count()).toBe(0)
    expect(
      await submenu
        .first()
        .getByRole('menuitem', { name: 'Online', exact: true })
        .locator('[class~="i-hugeicons:panel-top"]')
        .count()
    ).toBe(1)

    await submenu.first().getByRole('menuitem', { name: 'Online', exact: true }).click()
    await expect.poll(() => submenu.count()).toBe(2)
    await expect
      .poll(async () =>
        (await rowSubmenu().getByRole('menuitem').allTextContents()).slice(0, 6)
      )
      .toEqual([
        'ani.pm',
        'Re:ANIME',
        'AnimeStream',
        'Gotaku',
        'Anime Nexus',
        'AnimePahe'
      ])
    await rowSubmenu().getByRole('menuitem', { name: 'Anime Nexus', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe(`${origin}/websites?t=online&m=0&tb=anime-nexus`)
    await expect
      .poll(() => page.locator('.copy-toast').textContent())
      .toContain('Link copied to clipboard')

    await page.goto(origin + '/guides/tech/adblock')
    await ready()
    const browserTrigger = page.getByRole('button', {
      name: 'Section actions for Browser',
      exact: true
    })
    await browserTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Row', exact: true }).click()
    await submenu.waitFor()
    expect(await submenu.count()).toBe(1)
    await expect
      .poll(() => submenu.getByRole('menuitem').allTextContents())
      .toEqual(['Brave', 'Helium', 'Firefox', 'Ironfox', 'LibreWolf'])
    await submenu.getByRole('menuitem', { name: 'Brave', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe(`${origin}/guides/tech/adblock?tb=brave`)

    const generalTrigger = page.getByRole('button', {
      name: 'Section actions for General',
      exact: true
    })
    await generalTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Row', exact: true }).click()
    await submenu.waitFor()
    expect(await submenu.count()).toBe(1)
    expect(await submenu.locator('.section-menu-group-label').count()).toBe(0)
    await expect
      .poll(async () =>
        (await submenu.getByRole('menuitem').allTextContents()).slice(0, 3)
      )
      .toEqual(['NextDNS', 'Adguard', 'Control D'])
    await submenu.getByRole('menuitem', { name: 'NextDNS', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe(`${origin}/guides/tech/adblock?t=cloud-dns&c=extra-dns-info&tb=nextdns`)
  } finally {
    await context.close()
  }
})

test('table row deep links open tabs, collapsibles and <more> sections', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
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

    await page.goto(origin + '/websites?tb=anime-nexus')
    await ready()
    const tabAndMore = page.locator('[data-row-key="anime-nexus"]')
    await tabAndMore.waitFor({ state: 'visible' })
    const tabAndMoreState = await tabAndMore.evaluate((row) => {
      const shell = row.closest<HTMLElement>('.dt-shell')!
      const toggle = shell.querySelector<HTMLElement>('.dt-more-toggle')
      return {
        selectedTab: row
          .closest('.plugin-tabs')
          ?.querySelector('.plugin-tabs--tab[aria-selected="true"]')
          ?.textContent?.trim(),
        panelAnchor: row
          .closest('.plugin-tabs--content')
          ?.getAttribute('data-tab-anchor'),
        hidden: row.classList.contains('dt-row-hidden'),
        linked: row.classList.contains('dt-row-linked'),
        display: getComputedStyle(row).display,
        openMore: shell.dataset.openMore,
        expanded: toggle?.getAttribute('aria-expanded'),
        focused: document.activeElement === row,
        cellOutline: getComputedStyle(row.querySelector('td')!).outlineStyle
      }
    })
    expect(tabAndMoreState).toMatchObject({
      selectedTab: 'Online',
      panelAnchor: 'online',
      hidden: false,
      linked: true,
      display: 'table-row',
      openMore: '0',
      expanded: 'true',
      focused: false,
      cellOutline: 'none'
    })
    expect(new URL(page.url()).searchParams.get('tb')).toBe('anime-nexus')

    const animeTrigger = page.locator('h2#anime .section-menu-trigger')
    const menu = page.locator(
      '.section-menu-content:not(.section-menu-subcontent):visible'
    )
    await animeTrigger.click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Anime', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(`${origin}/websites?m=0&tb=anime-nexus#anime`)

    await page.goto(origin + '/guides/tech/adblock?tb=nextdns')
    await ready()
    const nested = page.locator('[data-row-key="nextdns"]')
    await nested.waitFor({ state: 'visible' })
    const nestedState = await nested.evaluate((row) => {
      const details = row.closest<HTMLDetailsElement>('details')
      return {
        selectedTab: row
          .closest('.plugin-tabs')
          ?.querySelector('.plugin-tabs--tab[aria-selected="true"]')
          ?.textContent?.trim(),
        collapsible: details?.dataset.collapsibleAnchor,
        collapsibleOpen: details?.open,
        collapsibleFocused: document.activeElement === details,
        collapsibleOutline: details ? getComputedStyle(details).outlineStyle : '',
        hidden: row.classList.contains('dt-row-hidden'),
        linked: row.classList.contains('dt-row-linked'),
        display: getComputedStyle(row).display
      }
    })
    expect(nestedState).toMatchObject({
      selectedTab: 'Cloud DNS',
      collapsible: 'extra-dns-info',
      collapsibleOpen: true,
      collapsibleFocused: false,
      collapsibleOutline: 'none',
      hidden: false,
      linked: true,
      display: 'table-row'
    })

    await page.goto(origin + '/websites?m=0')
    await ready()
    const moreToggle = page.locator('.dt-more-toggle[data-more-anchor="0"]')
    await moreToggle.waitFor({ state: 'visible' })
    expect(await moreToggle.getAttribute('aria-expanded')).toBe('true')
    expect(
      await page.locator('.plugin-tabs--tab[aria-selected="true"]').first().textContent()
    ).toContain('Online')

    await page.goto(origin + '/faq?c=what-s-the-best-reader-for-manga&tb=mihon')
    await ready()
    const faqRow = page.locator('[data-row-key="mihon"]')
    await faqRow.waitFor({ state: 'visible' })
    const faqState = await faqRow.evaluate((row) => {
      const details = row.closest<HTMLDetailsElement>('details')
      return {
        collapsible: details?.dataset.collapsibleAnchor,
        collapsibleOpen: details?.open,
        linked: row.classList.contains('dt-row-linked'),
        selected: row.getAttribute('aria-selected'),
        hidden: row.classList.contains('dt-row-hidden')
      }
    })
    expect(faqState).toEqual({
      collapsible: 'what-s-the-best-reader-for-manga',
      collapsibleOpen: true,
      linked: true,
      selected: 'true',
      hidden: false
    })

    await page.goto(origin + '/faq')
    await ready()
    const closedFaq = page.locator(
      'details[data-collapsible-anchor="what-s-the-best-reader-for-manga"]'
    )
    await closedFaq.waitFor()
    expect(
      await closedFaq.evaluate((details) => (details as HTMLDetailsElement).open)
    ).toBe(false)
    await page.evaluate(() => {
      const link = document.createElement('a')
      link.id = 'faq-query-test-link'
      link.href = '/faq?c=what-s-the-best-reader-for-manga&tb=mihon'
      link.textContent = 'FAQ deep link'
      link.style.cssText = 'position:fixed;top:240px;left:24px;z-index:100000'
      document.body.appendChild(link)
    })
    await page.locator('#faq-query-test-link').click()
    await expect
      .poll(
        () =>
          page.locator('[data-row-key="mihon"]').evaluate((row) => {
            const details = row.closest<HTMLDetailsElement>('details')
            return {
              collapsible: details?.dataset.collapsibleAnchor,
              collapsibleOpen: details?.open,
              linked: row.classList.contains('dt-row-linked'),
              selected: row.getAttribute('aria-selected'),
              hidden: row.classList.contains('dt-row-hidden')
            }
          }),
        { timeout: 5_000 }
      )
      .toEqual({
        collapsible: 'what-s-the-best-reader-for-manga',
        collapsibleOpen: true,
        linked: true,
        selected: 'true',
        hidden: false
      })

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(origin + '/software')
    await ready()
    await page.keyboard.press('Control+k')
    const search = page.locator('input.search-input:visible')
    await search.waitFor()
    await search.fill('mihon')
    const faqResult = page
      .locator('a.result[href*="faq?c=what-s-the-best-reader-for-manga"]')
      .first()
    await faqResult.waitFor()
    await faqResult.click()
    await page.waitForURL(/\/faq\?c=/)
    await expect
      .poll(
        () =>
          page.locator('[data-row-key="mihon"]').evaluate((row) => {
            const details = row.closest<HTMLDetailsElement>('details')
            return {
              collapsible: details?.dataset.collapsibleAnchor,
              collapsibleOpen: details?.open,
              linked: row.classList.contains('dt-row-linked'),
              selected: row.getAttribute('aria-selected'),
              hidden: row.classList.contains('dt-row-hidden')
            }
          }),
        { timeout: 5_000 }
      )
      .toEqual({
        collapsible: 'what-s-the-best-reader-for-manga',
        collapsibleOpen: true,
        linked: true,
        selected: 'true',
        hidden: false
      })
  } finally {
    await context.close()
  }
})

test('section menu shares list items in flat and grouped locations', async () => {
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

    await page.goto(origin + '/merch')
    await ready()
    await page
      .getByRole('button', { name: 'Section actions for YouTube', exact: true })
      .click()
    await menu.waitFor()
    const shareList = menu.getByRole('menuitem', {
      name: 'Share List Item',
      exact: true
    })
    expect(await shareList.isVisible()).toBe(true)
    expect(await shareList.locator('[class~="i-hugeicons:list"]').count()).toBe(1)
    expect(await shareList.locator('[class~="i-hugeicons:chevron-right"]').count()).toBe(
      1
    )
    await shareList.click()
    await submenu.first().waitFor()
    expect(await submenu.first().locator('.section-menu-group-label').count()).toBe(0)
    await expect
      .poll(() => submenu.first().getByRole('menuitem').allTextContents())
      .toEqual([
        'Anime Collective',
        'emgo316',
        'JobbytheHong',
        'KenKen',
        'Mecha Gaikotsu',
        'Solaris Japan',
        'Sukima Sangyo',
        'The Omnibus Collector'
      ])
    await submenu
      .first()
      .getByRole('menuitem', { name: 'Anime Collective', exact: true })
      .click()
    await menu.waitFor({ state: 'hidden' })
    await expect.poll(clipboard).toBe(`${origin}/merch?li=anime-collective`)
    await expect
      .poll(() => page.locator('.copy-toast').textContent())
      .toContain('Link copied to clipboard')

    await page.goto(origin + '/misc')
    await ready()
    await page
      .getByRole('button', { name: 'Section actions for Database', exact: true })
      .click()
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share List Item', exact: true }).click()
    await submenu.first().waitFor()
    await expect
      .poll(() => submenu.first().locator('.section-menu-group-label').allTextContents())
      .toEqual(['General'])
    await expect
      .poll(() => submenu.first().getByRole('menuitem').allTextContents())
      .toEqual(['General', 'More', 'Others', 'Novels', 'Related resources'])
    expect(
      await submenu
        .first()
        .getByRole('menuitem', { name: 'General', exact: true })
        .locator('[class~="i-hugeicons:panel-top"]')
        .count()
    ).toBe(1)
    expect(
      await submenu
        .first()
        .getByRole('menuitem', { name: 'More', exact: true })
        .locator('[class~="i-hugeicons:square-chevron-right"]')
        .count()
    ).toBe(1)
    await submenu.first().getByRole('menuitem', { name: 'More', exact: true }).click()
    await expect.poll(() => submenu.count()).toBe(2)
    await expect
      .poll(async () =>
        (await submenu.last().getByRole('menuitem').allTextContents()).slice(0, 3)
      )
      .toEqual(['Anime News Network', 'Anime Planet', 'aniSearch'])
    await submenu
      .last()
      .getByRole('menuitem', { name: 'Anime News Network', exact: true })
      .click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(clipboard)
      .toBe(`${origin}/misc?t=general&c=more&li=anime-news-network`)
  } finally {
    await context.close()
  }
})

test('list item deep links open tabs and collapsibles without shifting list geometry', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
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
    const listKey = 'anime-news-network'
    const selectedSelector = `li[data-list-key="${listKey}"]`
    const measure = () =>
      page.evaluate((key) => {
        const item = document.querySelector<HTMLElement>(`li[data-list-key="${key}"]`)!

        if (!item) return null

        const link = item.querySelector<HTMLElement>('a')!
        const range = document.createRange()
        range.selectNodeContents(link)
        const textRect = range.getBoundingClientRect()
        const itemRect = item.getBoundingClientRect()
        const before = getComputedStyle(item, '::before')
        const after = getComputedStyle(item, '::after')
        const probe = document.createElement('span')
        probe.style.color = 'var(--wotaku-c-text-1)'
        item.append(probe)
        const textColor = getComputedStyle(probe).color
        probe.remove()
        const linked = item.classList.contains('li-linked')
        const beforeLeft = parseFloat(before.left)
        const beforeTop = parseFloat(before.top)
        const beforeWidth = parseFloat(before.width)
        const beforeHeight = parseFloat(before.height)
        const accentLeft = itemRect.left + beforeLeft
        const accentTop = itemRect.top + beforeTop
        const accentBottom = itemRect.bottom - parseFloat(before.bottom)
        const accentHeight = accentBottom - accentTop
        const accentRight = accentLeft + beforeWidth
        const intersects =
          accentRight > textRect.left &&
          accentLeft < textRect.right &&
          accentBottom > textRect.top &&
          accentTop < textRect.bottom
        const markerCenterTop = linked
          ? beforeTop + (itemRect.height - beforeTop - parseFloat(before.bottom)) / 2
          : beforeTop + beforeHeight / 2

        return {
          text: {
            left: textRect.left,
            top: textRect.top,
            width: textRect.width,
            height: textRect.height
          },
          textOffsetLeft: textRect.left - itemRect.left,
          textOffsetTop: textRect.top - itemRect.top,
          itemLeft: itemRect.left,
          itemHeight: itemRect.height,
          paddingLeft: parseFloat(getComputedStyle(item).paddingLeft),
          parentPaddingLeft: parseFloat(
            getComputedStyle(item.parentElement!).paddingLeft
          ),
          listStyleType: getComputedStyle(item).listStyleType,
          markerCenterLeft: beforeLeft + beforeWidth / 2,
          markerCenterTop,
          markerBackground: before.backgroundColor,
          markerContent: before.content,
          markerWidth: beforeWidth,
          markerHeight: beforeHeight,
          accentBackground: before.backgroundColor,
          accentLeft,
          accentRight,
          accentHeight,
          accentWidth: beforeWidth,
          accentContent: before.content,
          textColor,
          highlightContent: after.content,
          highlightBackground: after.backgroundColor,
          highlightLeft: itemRect.left + parseFloat(after.left),
          highlightRight: itemRect.right - parseFloat(after.right),
          intersects,
          linked
        }
      }, listKey)

    await page.goto(origin + '/misc?t=general&c=more')
    await ready()
    await page.locator(selectedSelector).waitFor({ state: 'visible' })
    const unselected = await measure()
    expect(unselected).not.toBeNull()

    await page.goto(origin + '/misc?li=anime-news-network')
    await ready()
    const selected = page.locator(selectedSelector)
    await selected.waitFor({ state: 'visible' })
    const selectedGeometry = await measure()
    expect(selectedGeometry).not.toBeNull()
    expect(selectedGeometry!.linked).toBe(true)
    expect(unselected!.linked).toBe(false)
    expect(unselected!.markerContent).toBe('""')
    expect(unselected!.markerBackground).not.toBe('rgba(0, 0, 0, 0)')
    expect(unselected!.markerWidth).toBeGreaterThan(0)
    expect(unselected!.markerHeight).toBeGreaterThan(0)
    expect(selectedGeometry!.paddingLeft).toBe(unselected!.paddingLeft)
    expect(selectedGeometry!.accentContent).toBe('""')
    expect(selectedGeometry!.accentWidth).toBeCloseTo(3, 1)
    expect(selectedGeometry!.accentBackground).toBe(selectedGeometry!.textColor)
    expect(selectedGeometry!.accentHeight).toBeCloseTo(
      selectedGeometry!.itemHeight - 4,
      1
    )
    expect(unselected!.markerCenterLeft).toBeCloseTo(
      -unselected!.parentPaddingLeft / 2,
      1
    )
    expect(selectedGeometry!.markerCenterLeft).toBeCloseTo(
      unselected!.markerCenterLeft,
      1
    )
    expect(selectedGeometry!.markerCenterTop).toBeCloseTo(unselected!.markerCenterTop, 1)
    expect(selectedGeometry!.accentLeft).toBeLessThan(selectedGeometry!.itemLeft)
    expect(selectedGeometry!.accentRight).toBeLessThanOrEqual(
      selectedGeometry!.itemLeft - 0.5
    )
    expect(selectedGeometry!.highlightContent).toBe('""')
    expect(selectedGeometry!.highlightBackground).not.toBe('rgba(0, 0, 0, 0)')
    expect(selectedGeometry!.highlightLeft).toBeLessThan(selectedGeometry!.itemLeft)
    expect(selectedGeometry!.highlightLeft).toBeCloseTo(selectedGeometry!.accentLeft, 1)
    expect(selectedGeometry!.highlightRight).toBeGreaterThanOrEqual(
      selectedGeometry!.accentRight
    )
    expect(selectedGeometry!.intersects).toBe(false)
    expect(selectedGeometry!.textOffsetLeft).toBeCloseTo(unselected!.textOffsetLeft, 1)
    expect(selectedGeometry!.textOffsetTop).toBeCloseTo(unselected!.textOffsetTop, 1)
    expect(selectedGeometry!.text.width).toBeCloseTo(unselected!.text.width, 1)
    expect(selectedGeometry!.text.height).toBeCloseTo(unselected!.text.height, 1)

    const state = await selected.evaluate((item) => {
      const details = item.closest<HTMLDetailsElement>('details')
      const rect = item.getBoundingClientRect()
      return {
        selectedTab: item
          .closest('.plugin-tabs')
          ?.querySelector('.plugin-tabs--tab[aria-selected="true"]')
          ?.textContent?.trim(),
        collapsible: details?.dataset.collapsibleAnchor,
        collapsibleOpen: details?.open,
        linked: item.classList.contains('li-linked'),
        focused: document.activeElement === item,
        inViewport: rect.top >= 0 && rect.bottom <= innerHeight
      }
    })
    expect(state).toMatchObject({
      selectedTab: 'General',
      collapsible: 'more',
      collapsibleOpen: true,
      linked: true,
      focused: false,
      inViewport: true
    })
    expect(new URL(page.url()).searchParams.get('li')).toBe(listKey)

    await page.locator('h2#database .section-menu-trigger').click()
    const menu = page.locator(
      '.section-menu-content:not(.section-menu-subcontent):visible'
    )
    await menu.waitFor()
    await menu.getByRole('menuitem', { name: 'Share Database', exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(`${origin}/misc?li=${listKey}#database`)

    await page.goto(origin + '/guides/tech/adblock?li=nextdns')
    await ready()
    const nested = page.locator('li[data-list-key="nextdns"]')
    await nested.waitFor({ state: 'visible' })
    expect(
      await nested.evaluate((item) => ({
        selectedTab: item
          .closest('.plugin-tabs')
          ?.querySelector('.plugin-tabs--tab[aria-selected="true"]')
          ?.textContent?.trim(),
        linked: item.classList.contains('li-linked'),
        inViewport: item.getBoundingClientRect().top >= 0
      }))
    ).toEqual({
      selectedTab: 'Cloud DNS',
      linked: true,
      inViewport: true
    })
  } finally {
    await context.close()
  }
})

test('search previews target list items and deep-link scrolling centers them', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce'
  })

  try {
    await context.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(true))
      localStorage.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('off'))
      localStorage.setItem('preference-effects-v2', 'on')
    })
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    const listKey = 'anime-news-network'

    await page.goto(`${origin}/?q=Anime News Network`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'Anime News Network') {
      await search.fill('Anime News Network')
    }
    const result = page.locator(`a.result[data-preview-list="${listKey}"]`).first()
    await result.waitFor()
    await result.locator('.excerpt li[data-preview-list-key]').first().waitFor()
    await page.waitForTimeout(700)
    const preview = await result.evaluate((element, key) => {
      const excerpt = element.querySelector<HTMLElement>('.excerpt')!
      const target = excerpt.querySelector<HTMLElement>(
        `li[data-preview-list-key="${key}"]`
      )!
      const excerptRect = excerpt.getBoundingClientRect()
      const mark = target.querySelector<HTMLElement>('mark[data-markjs="true"]')
      const markRect = mark?.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      const scale =
        excerpt.offsetHeight > 0 && excerptRect.height > 0
          ? excerptRect.height / excerpt.offsetHeight
          : 1
      const centerDelta =
        markRect && scale > 0
          ? (markRect.top + markRect.bottom - excerptRect.top - excerptRect.bottom) /
            (2 * scale)
          : 0
      const accent = getComputedStyle(target, '::before')
      const highlight = getComputedStyle(target, '::after')
      const sibling = excerpt.querySelector<HTMLElement>(
        'li[data-preview-list-key]:not(.preview-target)'
      )
      const siblingMarker = sibling ? getComputedStyle(sibling, '::before') : null
      return {
        href: element.getAttribute('href'),
        previewList: (element as HTMLElement).dataset.previewList,
        targetFound: Boolean(target),
        linkedClass: target.classList.contains('preview-target'),
        leakedKeys: excerpt.querySelectorAll('[data-list-key], [data-list-parent-key]')
          .length,
        targetText: target.textContent?.trim() ?? '',
        marker:
          siblingMarker &&
          siblingMarker.content === '""' &&
          parseFloat(siblingMarker.width) > 0 &&
          siblingMarker.backgroundColor !== 'rgba(0, 0, 0, 0)',
        highlighted:
          highlight.content === '""' &&
          highlight.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
          accent.content === '""' &&
          parseFloat(accent.width) > 0 &&
          parseFloat(highlight.left) <= parseFloat(accent.left) + 0.5 &&
          parseFloat(highlight.left) >= parseFloat(accent.left) - 0.5,
        markText: mark?.textContent?.toLowerCase() ?? '',
        markInView:
          !markRect ||
          (markRect.top >= excerptRect.top - 1 &&
            markRect.bottom <= excerptRect.bottom + 1 &&
            markRect.left >= excerptRect.left - 1 &&
            markRect.right <= excerptRect.right + 1),
        targetFitsWidth:
          targetRect.width > 0 &&
          targetRect.left >= excerptRect.left - 1 &&
          targetRect.right <= excerptRect.right + 1,
        centered: Math.abs(centerDelta) <= 2.5,
        scrolled: excerpt.scrollTop > 0
      }
    }, listKey)
    expect(preview.href).toBe(`/misc?t=general&c=more&li=${listKey}`)
    expect(preview.previewList).toBe(listKey)
    expect(preview.targetFound).toBe(true)
    expect(preview.linkedClass).toBe(true)
    expect(preview.leakedKeys).toBe(0)
    expect(preview.targetText).toContain('Anime News Network')
    expect(preview.marker).toBe(true)
    expect(preview.highlighted).toBe(true)
    expect(preview.markText).toBe('anime')
    expect(preview.markInView).toBe(true)
    expect(preview.targetFitsWidth).toBe(true)
    expect(preview.centered).toBe(true)
    expect(preview.scrolled).toBe(true)

    await result.click()
    await page.waitForURL(/\/misc\?.*li=anime-news-network/)
    await expect
      .poll(
        () =>
          page.evaluate((key) => {
            const item = document.querySelector<HTMLElement>(
              `.WotakuDoc li[data-list-key="${key}"]`
            )
            if (!item) return null
            const rect = item.getBoundingClientRect()
            const details = item.closest<HTMLDetailsElement>('details')
            return {
              selectedTab: item
                .closest('.plugin-tabs')
                ?.querySelector('[aria-selected="true"]')
                ?.textContent?.trim(),
              collapsibleOpen: details?.open,
              linked: item.classList.contains('li-linked'),
              top: Math.round(rect.top),
              bottom: Math.round(rect.bottom),
              viewport: innerHeight
            }
          }, listKey),
        { timeout: 5_000 }
      )
      .toSatisfy(
        (item) =>
          item !== null &&
          item.selectedTab === 'General' &&
          item.collapsibleOpen === true &&
          item.linked === true &&
          item.top >= -1 &&
          item.bottom <= item.viewport
      )
  } finally {
    await context.close()
  }
})

test('compact-mode sidebar renders as a detached rounded rail', async () => {
  for (const [width, colorScheme] of [
    [960, 'light'],
    [1440, 'dark']
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      colorScheme,
      reducedMotion: 'reduce'
    })

    try {
      await context.addInitScript(() => {
        localStorage.setItem('preference-compact-bar', 'on')
        localStorage.setItem('preference-compact-bar-float', 'on')
        localStorage.setItem('preference-compact-bar-pinned', 'on')
      })
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin + '/websites')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      const rail = page.locator('.compact-bar-rail')
      await rail.waitFor({ state: 'visible' })
      await page.evaluate(() => document.fonts.ready)

      const geometry = await page.evaluate(() => {
        const rail = document.querySelector<HTMLElement>('.compact-bar-rail')!
        const box = rail.getBoundingClientRect()
        const actionsBox = document
          .querySelector<HTMLElement>('.compact-bar-actions')!
          .getBoundingClientRect()
        const logo = document
          .querySelector('.compact-bar-logo .logo')!
          .getBoundingClientRect()
        const firstItem = document
          .querySelector('.compact-bar-item')!
          .getBoundingClientRect()
        const footer = document
          .querySelector('.compact-bar-footer')!
          .getBoundingClientRect()
        const scroller = document.querySelector<HTMLElement>('.compact-bar-scroll')!
        const content = document.querySelector<HTMLElement>('.WotakuContent')!
        const contentInner = document.querySelector<HTMLElement>(
          '.WotakuDoc .content-container'
        )!
        const contentInnerBox = contentInner.getBoundingClientRect()
        const navbarTitle = document.querySelector<HTMLElement>('.WotakuNavBar .title')!
        const style = getComputedStyle(rail)
        return {
          left: Math.round(box.left),
          top: Math.round(box.top),
          width: Math.round(box.width),
          railGap: Math.round(actionsBox.top - box.bottom),
          actionsBottomGap: Math.round(innerHeight - actionsBox.bottom),
          radius: style.borderRadius,
          borderWidth: style.borderTopWidth,
          borderStyle: style.borderTopStyle,
          hasShadow: style.boxShadow !== 'none',
          railCenterX: Math.round(box.left + box.width / 2),
          logoCenterX: Math.round(logo.left + logo.width / 2),
          logoTopGap: Math.round(logo.top - box.top),
          itemLeftGap: Math.round(firstItem.left - box.left),
          itemRightGap: Math.round(box.right - firstItem.right),
          footerBottomGap: Math.round(box.bottom - footer.bottom),
          firstItemInside:
            firstItem.left > box.left &&
            firstItem.right < box.right &&
            firstItem.top > box.top &&
            firstItem.bottom < box.bottom,
          navbarTitleHidden: getComputedStyle(navbarTitle).display === 'none',
          contentPaddingLeft: getComputedStyle(content).paddingLeft,
          contentCenterOffset: Math.round(
            contentInnerBox.left + contentInnerBox.width / 2 - innerWidth / 2
          ),
          scrollOverflowY: getComputedStyle(scroller).overflowY
        }
      })

      expect(geometry).toEqual({
        left: 12,
        top: 12,
        width: 58,
        railGap: 8,
        actionsBottomGap: 12,
        radius: '16px',
        borderWidth: '1px',
        borderStyle: 'solid',
        hasShadow: true,
        railCenterX: 41,
        logoCenterX: 41,
        logoTopGap: 15,
        itemLeftGap: 9,
        itemRightGap: 9,
        footerBottomGap: 9,
        firstItemInside: true,
        navbarTitleHidden: true,
        contentPaddingLeft: '0px',
        contentCenterOffset: 0,
        scrollOverflowY: 'auto'
      })

      await rail.locator('.compact-bar-item').first().hover()
      const tooltip = page.locator('.compact-bar-tooltip')
      await tooltip.waitFor({ state: 'visible' })
      expect(
        await tooltip.evaluate((element) => {
          const sidebar = document
            .querySelector('.WotakuSidebar')!
            .getBoundingClientRect()
          return Math.round(
            parseFloat((element as HTMLElement).style.left) - sidebar.right
          )
        })
      ).toBe(10)

      await page.evaluate(() => window.scrollTo(0, 600))
      const afterScroll = await rail.evaluate((element) => {
        const box = element.getBoundingClientRect()
        return { left: Math.round(box.left), top: Math.round(box.top) }
      })
      expect(afterScroll).toEqual({ left: 12, top: 12 })
    } finally {
      await context.close()
    }
  }
})

test('compact and floating sidebars center page content and footer in the viewport', async () => {
  for (const floatMode of ['off', 'on'] as const) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 852 },
      reducedMotion: 'reduce'
    })

    try {
      await context.addInitScript((floatMode) => {
        localStorage.setItem('preference-compact-bar', 'on')
        localStorage.setItem('preference-compact-bar-float', floatMode)
        localStorage.setItem('preference-compact-bar-pinned', 'on')
      }, floatMode)
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      const ready = async () => {
        await page.waitForFunction(
          () => !document.documentElement.classList.contains('mobile-navigation-pending')
        )
        await page.evaluate(() => document.fonts.ready)
      }
      const measure = () =>
        page.evaluate(() => {
          const centerOffset = (selector: string) => {
            const element = document.querySelector<HTMLElement>(selector)
            if (!element) return null
            const box = element.getBoundingClientRect()
            return Math.round(box.left + box.width / 2 - innerWidth / 2)
          }
          const content = document.querySelector<HTMLElement>('.WotakuContent')!
          return {
            paddingLeft: getComputedStyle(content).paddingLeft,
            paddingRight: getComputedStyle(content).paddingRight,
            contentCenterOffset: centerOffset('.WotakuDoc .content-container'),
            heroCenterOffset: centerOffset('.wotaku-hero'),
            footerCenterOffset: centerOffset('.site-footer .footer-center')
          }
        })

      await page.goto(origin + '/websites')
      await ready()
      expect(await measure()).toEqual({
        paddingLeft: '0px',
        paddingRight: '0px',
        contentCenterOffset: 0,
        heroCenterOffset: null,
        footerCenterOffset: null
      })

      await page.goto(origin + '/')
      await ready()
      expect(await measure()).toEqual({
        paddingLeft: '0px',
        paddingRight: '0px',
        contentCenterOffset: null,
        heroCenterOffset: 0,
        footerCenterOffset: 0
      })
    } finally {
      await context.close()
    }
  }
})

test('compact bar mode switches between classic, compact and float', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
    reducedMotion: 'reduce'
  })

  try {
    await context.addInitScript(() => {
      localStorage.setItem('preference-compact-bar', 'on')
    })
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/websites')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    const sidebar = page.locator('.WotakuSidebar')
    await sidebar.waitFor({ state: 'attached' })
    await page.evaluate(() => document.fonts.ready)

    const compactState = () =>
      page.evaluate(() => {
        const root = document.documentElement
        const sidebar = document.querySelector<HTMLElement>('.WotakuSidebar')!
        const box = sidebar.getBoundingClientRect()
        const rail = document.querySelector<HTMLElement>('.compact-bar-rail')!
        const actions = document.querySelector<HTMLElement>('.compact-bar-actions')
        const navbarActions = document.querySelector<HTMLElement>(
          '.WotakuNav .nav-actions-container'
        )
        const logo = document.querySelector<HTMLElement>('.compact-bar-logo')!
        const navbarTitle = document.querySelector<HTMLElement>('.WotakuNavBar .title')!
        return {
          compactClass: root.classList.contains('compact-bar'),
          floatClass: root.classList.contains('compact-bar-float'),
          hidden: sidebar.classList.contains('sidebar-hidden'),
          left: Math.round(box.left),
          top: Math.round(box.top),
          width: Math.round(box.width),
          bottomGap: Math.round(innerHeight - box.bottom),
          radius: getComputedStyle(rail).borderRadius,
          actionsDisplay: actions ? getComputedStyle(actions).display : 'none',
          navbarActionsDisplay: navbarActions
            ? getComputedStyle(navbarActions).display
            : 'none',
          logoDisplay: getComputedStyle(logo).display,
          navbarTitleDisplay: getComputedStyle(navbarTitle).display,
          contentPaddingLeft: getComputedStyle(
            document.querySelector<HTMLElement>('.WotakuContent')!
          ).paddingLeft
        }
      })

    await page.mouse.move(400, 200)
    await expect.poll(async () => (await compactState()).hidden).toBe(true)
    expect(await compactState()).toMatchObject({
      compactClass: true,
      floatClass: false,
      hidden: true,
      actionsDisplay: 'none',
      navbarActionsDisplay: 'flex',
      logoDisplay: 'flex',
      navbarTitleDisplay: 'none',
      contentPaddingLeft: '0px'
    })
    expect((await compactState()).left).toBeLessThan(0)

    await page.mouse.move(40, 200)
    await expect.poll(async () => (await compactState()).hidden).toBe(false)
    expect(await compactState()).toMatchObject({
      left: 0,
      top: 0,
      width: 72,
      bottomGap: 0,
      radius: '0px'
    })

    const actions = page.getByRole('group', { name: 'Site actions', exact: true })
    const openSettings = async (scope: typeof page | ReturnType<typeof page.locator>) => {
      await scope.locator('.settings-menu-flyout > .button').click()
      const menu = page.locator('.settings-menu-flyout .WotakuMenu')
      await menu.waitFor({ state: 'visible' })
      await menu.getByRole('tab', { name: 'Layout', exact: true }).click()
      return menu
    }

    let menu = await openSettings(page)
    let modeGroup = menu.getByRole('radiogroup', {
      name: 'Sidebar Style',
      exact: true
    })
    await modeGroup.waitFor()
    expect(
      await menu.getByRole('radiogroup', { name: 'Float', exact: true }).count()
    ).toBe(0)
    expect(
      await modeGroup.getByRole('radio', { name: 'Classic', exact: true }).isChecked()
    ).toBe(false)
    expect(
      await modeGroup.getByRole('radio', { name: 'Compact', exact: true }).isChecked()
    ).toBe(true)
    expect(
      await modeGroup.getByRole('radio', { name: 'Float', exact: true }).isChecked()
    ).toBe(false)
    let pinGroup = menu.getByRole('radiogroup', {
      name: 'Pin Sidebar',
      exact: true
    })
    await pinGroup.waitFor()
    expect(
      await pinGroup.getByRole('radio', { name: 'Off', exact: true }).isChecked()
    ).toBe(true)

    await modeGroup.getByRole('radio', { name: 'Float', exact: true }).click()
    await expect
      .poll(() =>
        page.evaluate(() => ({
          compactBar: localStorage.getItem('preference-compact-bar'),
          compactBarFloat: localStorage.getItem('preference-compact-bar-float')
        }))
      )
      .toEqual({ compactBar: 'on', compactBarFloat: 'on' })
    await expect.poll(async () => (await compactState()).floatClass).toBe(true)
    await expect
      .poll(() => sidebar.evaluate((el) => el.classList.contains('sidebar-hidden')))
      .toBe(true)
    await page.mouse.move(70, 200)
    await expect
      .poll(() => sidebar.evaluate((el) => el.classList.contains('sidebar-hidden')))
      .toBe(false)
    expect(await compactState()).toMatchObject({
      compactClass: true,
      floatClass: true,
      left: 12,
      top: 12,
      width: 58,
      bottomGap: 12,
      radius: '16px',
      actionsDisplay: 'block',
      navbarActionsDisplay: 'none',
      logoDisplay: 'flex',
      navbarTitleDisplay: 'none',
      contentPaddingLeft: '0px'
    })

    const sidebarActions = page.locator('.compact-bar-actions')
    await expect
      .poll(() =>
        sidebarActions
          .getByRole('group', { name: 'Site actions', exact: true })
          .isVisible()
      )
      .toBe(true)
    menu = await openSettings(sidebarActions)
    modeGroup = menu.getByRole('radiogroup', {
      name: 'Sidebar Style',
      exact: true
    })
    await modeGroup.waitFor()
    expect(
      await modeGroup.getByRole('radio', { name: 'Float', exact: true }).isChecked()
    ).toBe(true)
    pinGroup = menu.getByRole('radiogroup', {
      name: 'Pin Sidebar',
      exact: true
    })
    await pinGroup.waitFor()
    expect(
      await pinGroup.getByRole('radio', { name: 'Off', exact: true }).isChecked()
    ).toBe(true)
    await pinGroup.getByRole('radio', { name: 'On', exact: true }).click()
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem('preference-compact-bar-pinned'))
      )
      .toBe('on')
    await modeGroup.getByRole('radio', { name: 'Classic', exact: true }).click()
    await expect
      .poll(async () => {
        const state = await compactState()
        return { compactClass: state.compactClass, floatClass: state.floatClass }
      })
      .toEqual({ compactClass: false, floatClass: false })
    await expect
      .poll(() =>
        page.evaluate(() => ({
          compactBar: localStorage.getItem('preference-compact-bar'),
          compactBarFloat: localStorage.getItem('preference-compact-bar-float')
        }))
      )
      .toEqual({ compactBar: 'off', compactBarFloat: 'off' })
    await expect
      .poll(async () => (await compactState()).navbarActionsDisplay)
      .toBe('flex')
    expect((await compactState()).contentPaddingLeft).toBe('280px')

    menu = await openSettings(page)
    modeGroup = menu.getByRole('radiogroup', {
      name: 'Sidebar Style',
      exact: true
    })
    await modeGroup.waitFor()
    expect(
      await modeGroup.getByRole('radio', { name: 'Classic', exact: true }).isChecked()
    ).toBe(true)
    await modeGroup.getByRole('radio', { name: 'Compact', exact: true }).click()
    await expect
      .poll(async () => {
        const state = await compactState()
        return { compactClass: state.compactClass, floatClass: state.floatClass }
      })
      .toEqual({ compactClass: true, floatClass: false })
    await expect
      .poll(() =>
        page.evaluate(() => ({
          compactBar: localStorage.getItem('preference-compact-bar'),
          compactBarFloat: localStorage.getItem('preference-compact-bar-float')
        }))
      )
      .toEqual({ compactBar: 'on', compactBarFloat: 'off' })
    expect(await compactState()).toMatchObject({
      compactClass: true,
      floatClass: false,
      left: 0,
      top: 0,
      width: 72,
      bottomGap: 0,
      radius: '0px',
      actionsDisplay: 'none',
      navbarActionsDisplay: 'flex',
      logoDisplay: 'flex',
      navbarTitleDisplay: 'none',
      contentPaddingLeft: '0px'
    })
    expect(await actions.count()).toBe(1)
  } finally {
    await context.close()
  }
})

test('compact and floating sidebars reveal on hover and stay pinned when enabled', async () => {
  for (const floatMode of ['off', 'on'] as const) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 852 },
      reducedMotion: 'reduce'
    })

    try {
      await context.addInitScript((floatMode) => {
        localStorage.setItem('preference-compact-bar', 'on')
        localStorage.setItem('preference-compact-bar-float', floatMode)
      }, floatMode)
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin + '/websites')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      const sidebar = page.locator('.WotakuSidebar')
      await sidebar.waitFor({ state: 'attached' })
      const visibleRight = floatMode === 'on' ? 70 : 72

      const sidebarState = () =>
        sidebar.evaluate((el) => {
          const box = el.getBoundingClientRect()
          return {
            hidden: el.classList.contains('sidebar-hidden'),
            opacity: getComputedStyle(el).opacity,
            right: Math.round(box.right)
          }
        })

      await page.mouse.move(400, 200)
      await expect.poll(async () => (await sidebarState()).hidden).toBe(true)
      expect(await sidebarState()).toMatchObject({ hidden: true, opacity: '0' })
      expect((await sidebarState()).right).toBeLessThan(0)

      await page.evaluate(() => window.scrollTo(0, 600))
      await page.waitForTimeout(100)
      expect(await sidebarState()).toMatchObject({ hidden: true, opacity: '0' })

      await page.mouse.move(70, 200)
      await expect.poll(async () => (await sidebarState()).hidden).toBe(false)
      expect(await sidebarState()).toMatchObject({ hidden: false, opacity: '1' })
      expect((await sidebarState()).right).toBe(visibleRight)

      await page.evaluate(() => window.scrollTo(0, 1200))
      await page.waitForTimeout(100)
      expect(await sidebarState()).toMatchObject({ hidden: false, opacity: '1' })

      await page.mouse.move(400, 200)
      await expect.poll(async () => (await sidebarState()).hidden).toBe(true)
      expect(await sidebarState()).toMatchObject({ hidden: true, opacity: '0' })
      expect((await sidebarState()).right).toBeLessThan(0)

      await page.evaluate(() => window.scrollTo(0, 200))
      await page.waitForTimeout(100)
      expect(await sidebarState()).toMatchObject({ hidden: true, opacity: '0' })

      await page.mouse.move(70, 200)
      await expect.poll(async () => (await sidebarState()).hidden).toBe(false)
      const actions =
        floatMode === 'on'
          ? page.locator('.compact-bar-actions')
          : page.locator('.WotakuNav .nav-actions-container')
      await actions.locator('.settings-menu-flyout > .button').click()
      const menu = page.locator('.settings-menu-flyout .WotakuMenu')
      await menu.waitFor({ state: 'visible' })
      await menu.getByRole('tab', { name: 'Layout', exact: true }).click()
      const pinGroup = menu.getByRole('radiogroup', {
        name: 'Pin Sidebar',
        exact: true
      })
      await pinGroup.getByRole('radio', { name: 'On', exact: true }).click()
      await expect
        .poll(() =>
          page.evaluate(() => localStorage.getItem('preference-compact-bar-pinned'))
        )
        .toBe('on')
      await page.keyboard.press('Escape')
      await menu.waitFor({ state: 'hidden' })
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.mouse.move(400, 200)
      await expect.poll(async () => (await sidebarState()).hidden).toBe(false)
      expect(await sidebarState()).toMatchObject({
        hidden: false,
        opacity: '1',
        right: visibleRight
      })
      await page.evaluate(() => window.scrollTo(0, 1400))
      await page.waitForTimeout(100)
      expect(await sidebarState()).toMatchObject({ hidden: false, opacity: '1' })
    } finally {
      await context.close()
    }
  }
})

test('compact and floating sidebars stay visible while navigating flyout submenus', async () => {
  for (const floatMode of ['off', 'on'] as const) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 852 },
      reducedMotion: 'reduce'
    })

    try {
      await context.addInitScript((floatMode) => {
        localStorage.setItem('preference-compact-bar', 'on')
        localStorage.setItem('preference-compact-bar-float', floatMode)
      }, floatMode)
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin + '/websites')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )

      const sidebar = page.locator('.WotakuSidebar')
      const isHidden = () =>
        sidebar.evaluate((el) => el.classList.contains('sidebar-hidden'))

      await page.mouse.move(400, 200)
      await expect.poll(isHidden).toBe(true)

      await page.mouse.move(40, 200)
      await expect.poll(isHidden).toBe(false)

      const guides = page
        .locator('.compact-bar-item[aria-haspopup="true"]')
        .filter({ hasText: 'Guides' })
      await guides.hover()
      const flyout = page.locator('#compact-bar-flyout-0')
      await flyout.waitFor({ state: 'visible' })

      await flyout.locator('.flyout-link', { hasText: 'Anime' }).hover()
      const submenu = page.locator('#compact-bar-flyout-1')
      await submenu.waitFor({ state: 'visible' })

      await submenu.locator('.flyout-link', { hasText: 'Disc Ripping' }).hover()
      await expect.poll(isHidden).toBe(false)
      expect(await sidebar.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
      expect(await submenu.isVisible()).toBe(true)

      await page.mouse.move(600, 300)
      await expect.poll(isHidden).toBe(true)
    } finally {
      await context.close()
    }
  }
})

test('sidebar float renders a separate site actions float with working panels', async () => {
  for (const [width, colorScheme] of [
    [960, 'light'],
    [1280, 'dark']
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      colorScheme,
      reducedMotion: 'reduce'
    })

    try {
      await context.addInitScript(() => {
        localStorage.setItem('preference-compact-bar', 'on')
        localStorage.setItem('preference-compact-bar-float', 'on')
        localStorage.setItem('preference-compact-bar-pinned', 'on')
      })
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(origin + '/websites')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      const actionsFloat = page.locator('.compact-bar-actions')
      await actionsFloat.waitFor({ state: 'visible' })
      await page.evaluate(() => document.fonts.ready)

      expect(await page.locator('.WotakuNav .nav-actions-container').count()).toBe(0)

      const geometry = await page.evaluate(() => {
        const sidebar = document.querySelector<HTMLElement>('.WotakuSidebar')!
        const rail = document.querySelector<HTMLElement>('.compact-bar-rail')!
        const actions = document.querySelector<HTMLElement>('.compact-bar-actions')!
        const railBox = rail.getBoundingClientRect()
        const box = actions.getBoundingClientRect()
        const items = [...actions.querySelectorAll<HTMLElement>('.nav-action')].map(
          (item) => item.getBoundingClientRect()
        )
        const icons = [
          ...actions.querySelectorAll<HTMLElement>(
            '.nav-action--search .nav-action-icon'
          ),
          ...actions.querySelectorAll<HTMLElement>(
            '.nav-action--bookmarks .bookmarks-btn-icon'
          ),
          ...actions.querySelectorAll<HTMLElement>(
            '.nav-action--settings .settings-menu-flyout .option-icon'
          ),
          ...actions.querySelectorAll<HTMLElement>(
            '.nav-action--link .WotakuSocialLink > span'
          )
        ].map((icon) => icon.getBoundingClientRect())
        const style = getComputedStyle(actions)
        const railStyle = getComputedStyle(rail)
        return {
          sidebarRight: Math.round(sidebar.getBoundingClientRect().right),
          left: Math.round(box.left),
          width: Math.round(box.width),
          gap: Math.round(box.top - railBox.bottom),
          bottomGap: Math.round(innerHeight - box.bottom),
          radius: style.borderRadius,
          borderWidth: style.borderTopWidth,
          borderStyle: style.borderTopStyle,
          hasShadow: style.boxShadow !== 'none',
          matchesRailSurface:
            style.backgroundColor === railStyle.backgroundColor &&
            style.borderRadius === railStyle.borderRadius &&
            style.boxShadow === railStyle.boxShadow,
          itemCount: items.length,
          itemSizes: items.map((item) => [
            Math.round(item.width),
            Math.round(item.height)
          ]),
          iconSizes: icons.map((icon) => [
            Math.round(icon.width),
            Math.round(icon.height)
          ]),
          itemsInside:
            items.every(
              (item) =>
                item.left > box.left &&
                item.right < box.right &&
                item.top > box.top &&
                item.bottom < box.bottom
            ) &&
            items.every(
              (item, index) => index === 0 || item.top > items[index - 1].bottom
            )
        }
      })

      expect(geometry).toEqual({
        sidebarRight: 70,
        left: 12,
        width: 58,
        gap: 8,
        bottomGap: 12,
        radius: '16px',
        borderWidth: '1px',
        borderStyle: 'solid',
        hasShadow: true,
        matchesRailSurface: true,
        itemCount: 5,
        itemSizes: [
          [40, 40],
          [40, 40],
          [40, 40],
          [40, 40],
          [40, 40]
        ],
        iconSizes: [
          [20, 20],
          [20, 20],
          [20, 20],
          [20, 20],
          [20, 20]
        ],
        itemsInside: true
      })

      const controls = await actionsFloat.locator('.nav-action').evaluateAll((items) =>
        items.map((item) => {
          const control = item.querySelector<HTMLElement>('button, a')!
          return {
            tag: control.tagName,
            label: control.getAttribute('aria-label'),
            href: control.getAttribute('href'),
            target: control.getAttribute('target'),
            rel: control.getAttribute('rel')
          }
        })
      )
      expect(controls).toEqual([
        { tag: 'BUTTON', label: 'Search', href: null, target: null, rel: null },
        { tag: 'BUTTON', label: 'Bookmarks', href: null, target: null, rel: null },
        { tag: 'BUTTON', label: 'Settings', href: null, target: null, rel: null },
        {
          tag: 'A',
          label: 'GitHub',
          href: 'https://github.com/wotakumoe/Wotaku',
          target: '_blank',
          rel: 'noopener'
        },
        {
          tag: 'A',
          label: 'Discord',
          href: 'https://discord.gg/vShRGx8ZBC',
          target: '_blank',
          rel: 'noopener'
        }
      ])

      const hoverState = async (selector: string) => {
        const control = page.locator(selector).first()
        await control.hover()
        await page.waitForTimeout(250)
        return control.evaluate((el) => {
          const style = getComputedStyle(el)
          const icon = el.querySelector<HTMLElement>('span') ?? el
          return {
            backgroundColor: style.backgroundColor,
            color: style.color,
            iconColor: getComputedStyle(icon).color,
            opacity: style.opacity,
            borderRadius: style.borderRadius
          }
        })
      }
      const railHover = await hoverState('.compact-bar-item')
      for (const selector of [
        '.compact-bar-actions .nav-action--search .nav-action-btn',
        '.compact-bar-actions .nav-action--bookmarks .bookmarks-btn',
        '.compact-bar-actions .nav-action--settings .settings-menu-flyout > .button',
        '.compact-bar-actions .nav-action--link .WotakuSocialLink'
      ]) {
        expect(await hoverState(selector)).toEqual(railHover)
      }

      await actionsFloat.getByRole('button', { name: 'Search', exact: true }).click()
      const search = page.getByRole('searchbox', { name: 'Search', exact: true })
      await search.waitFor()
      await page.keyboard.press('Escape')
      await search.waitFor({ state: 'hidden' })

      await actionsFloat.locator('.settings-menu-flyout > .button').click()
      const menu = actionsFloat.locator('.settings-menu-flyout .WotakuMenu')
      await menu.waitFor({ state: 'visible' })
      const menuBox = await page.evaluate(() => {
        const menu = document.querySelector<HTMLElement>(
          '.compact-bar-actions .settings-menu-flyout .WotakuMenu'
        )!
        const sidebar = document.querySelector<HTMLElement>('.WotakuSidebar')!
        const box = menu.getBoundingClientRect()
        return {
          gap: Math.round(box.left - sidebar.getBoundingClientRect().right),
          top: Math.round(box.top),
          bottom: Math.round(box.bottom),
          right: Math.round(box.right)
        }
      })
      expect(menuBox.gap).toBe(10)
      expect(menuBox.top).toBeGreaterThanOrEqual(8)
      expect(menuBox.bottom).toBeLessThanOrEqual(852 - 8)
      expect(menuBox.right).toBeLessThanOrEqual(width - 8)
      await menu.getByRole('tab', { name: 'Layout', exact: true }).click()
      await menu.getByRole('heading', { name: 'Sidebar Style', exact: true }).waitFor()
      await page.keyboard.press('Escape')
      await menu.waitFor({ state: 'hidden' })

      await actionsFloat.locator('.bookmarks-btn').click()
      const panel = actionsFloat.locator('.bookmarks-panel')
      await panel.waitFor({ state: 'visible' })
      const panelBox = await page.evaluate(() => {
        const panel = document.querySelector<HTMLElement>(
          '.compact-bar-actions .bookmarks-panel'
        )!
        const sidebar = document.querySelector<HTMLElement>('.WotakuSidebar')!
        const box = panel.getBoundingClientRect()
        return {
          gap: Math.round(box.left - sidebar.getBoundingClientRect().right),
          top: Math.round(box.top),
          bottom: Math.round(box.bottom),
          right: Math.round(box.right)
        }
      })
      expect(panelBox.gap).toBe(10)
      expect(panelBox.top).toBeGreaterThanOrEqual(8)
      expect(panelBox.bottom).toBeLessThanOrEqual(852 - 8)
      expect(panelBox.right).toBeLessThanOrEqual(width - 8)
      await page.keyboard.press('Escape')
      await panel.waitFor({ state: 'hidden' })
      expect(errors).toEqual([])
    } finally {
      await context.close()
    }
  }
})

test('sidebar float panels stay within the viewport and scroll when content grows', async () => {
  for (const [width, height, colorScheme] of [
    [960, 852, 'light'],
    [1280, 420, 'dark']
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height },
      colorScheme,
      reducedMotion: 'reduce'
    })

    try {
      await context.addInitScript(() => {
        localStorage.setItem('preference-compact-bar', 'on')
        localStorage.setItem('preference-compact-bar-float', 'on')
        localStorage.setItem('preference-compact-bar-pinned', 'on')
      })
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(origin + '/websites')
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      const actionsFloat = page.locator('.compact-bar-actions')
      await actionsFloat.waitFor({ state: 'visible' })

      await actionsFloat.locator('.settings-menu-flyout > .button').click()
      const menu = actionsFloat.locator('.settings-menu-flyout .WotakuMenu')
      await menu.waitFor({ state: 'visible' })
      const initialBottom = await menu.evaluate((el) =>
        Math.round(el.getBoundingClientRect().bottom)
      )

      for (const tabName of ['Layout', 'Others', 'Look']) {
        const tab = menu.getByRole('tab', { name: tabName, exact: true })
        const tabBox = await tab.boundingBox()
        expect(tabBox).not.toBeNull()
        await page.mouse.move(
          tabBox!.x + tabBox!.width / 2,
          tabBox!.y + tabBox!.height / 2
        )
        await page.mouse.down()
        await page.waitForTimeout(80)
        expect(
          await menu.evaluate((el) => Math.round(el.getBoundingClientRect().bottom))
        ).toBe(initialBottom)
        await page.mouse.up()
        await expect.poll(() => menu.isVisible()).toBe(true)
        expect(await tab.getAttribute('aria-selected')).toBe('true')
        await page.waitForTimeout(250)
        expect(
          await menu.evaluate((el) => Math.round(el.getBoundingClientRect().bottom))
        ).toBe(initialBottom)
      }

      await menu.locator('.accent-trigger').click()
      await expect
        .poll(() =>
          menu.evaluate((el) => {
            const box = el.getBoundingClientRect()
            return {
              top: Math.round(box.top),
              bottom: Math.round(box.bottom),
              scrollable: el.scrollHeight > el.clientHeight
            }
          })
        )
        .toSatisfy(
          (box) =>
            box.top >= 8 && box.bottom <= height - 8 && (height > 420 || box.scrollable)
        )

      if (height === 420) {
        const box = await menu.boundingBox()
        expect(box).not.toBeNull()
        await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
        await page.mouse.wheel(0, 300)
        await expect.poll(() => menu.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      }

      await page.keyboard.press('Escape')
      await menu.waitFor({ state: 'hidden' })
      await actionsFloat.locator('.bookmarks-btn').click()
      const panel = actionsFloat.locator('.bookmarks-panel')
      await panel.waitFor({ state: 'visible' })
      await expect
        .poll(() =>
          panel.evaluate((el) => {
            const box = el.getBoundingClientRect()
            return {
              top: Math.round(box.top),
              bottom: Math.round(box.bottom),
              scrollHeight:
                el.querySelector<HTMLElement>('.bookmarks-scroll')!.clientHeight
            }
          })
        )
        .toSatisfy(
          (box) =>
            box.top >= 8 && box.bottom <= height - 8 && box.scrollHeight <= height - 16
        )
    } finally {
      await context.close()
    }
  }
})

test('search table previews fit the excerpt width and center table matches', async () => {
  for (const [width, reducedMotion] of [
    [1024, 'reduce'],
    [390, 'no-preference']
  ] as const) {
    const compact = width < 960
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      hasTouch: compact,
      isMobile: compact,
      reducedMotion
    })

    try {
      await context.addInitScript(() => {
        localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(true))
        localStorage.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('off'))
        localStorage.setItem('preference-effects-v2', 'on')
      })
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(`${origin}/?q=TachiyomiAZ`)
      const search = page.getByRole('searchbox')
      await search.waitFor()
      if ((await search.inputValue()) !== 'TachiyomiAZ') {
        await search.fill('TachiyomiAZ')
      }
      await page.locator('#localsearch-item-1').waitFor()
      await page.locator('.result .excerpt .dt-shell').first().waitFor()
      await page
        .locator('.result .excerpt .dt-table mark[data-markjs="true"]')
        .first()
        .waitFor()
      await page.waitForTimeout(reducedMotion === 'no-preference' ? 1200 : 1000)
      const previews = await page.evaluate(() => {
        const previews = [...document.querySelectorAll<HTMLElement>('.result .excerpt')]
          .filter((excerpt) => excerpt.querySelector('.dt-shell'))
          .map((excerpt) => {
            const excerptRect = excerpt.getBoundingClientRect()
            const tables = [...excerpt.querySelectorAll<HTMLTableElement>('.dt-table')]
            const shells = [...excerpt.querySelectorAll<HTMLElement>('.dt-shell')]
            const scale =
              excerpt.offsetHeight > 0 && excerptRect.height > 0
                ? excerptRect.height / excerpt.offsetHeight
                : 1
            const tableMarks = [
              ...excerpt.querySelectorAll<HTMLElement>(
                '.dt-table mark[data-markjs="true"]'
              )
            ]
            const mark = tableMarks[0]
            const markRect = mark?.getBoundingClientRect()
            const maxScroll = Math.max(0, excerpt.scrollHeight - excerpt.clientHeight)
            const unclamped = excerpt.scrollTop > 1 && excerpt.scrollTop < maxScroll - 1
            const markInView = markRect
              ? markRect.top >= excerptRect.top - 1 &&
                markRect.bottom <= excerptRect.bottom + 1 &&
                markRect.left >= excerptRect.left - 1 &&
                markRect.right <= excerptRect.right + 1
              : true
            const centerDelta =
              markRect && scale > 0
                ? (markRect.top +
                    markRect.bottom -
                    excerptRect.top -
                    excerptRect.bottom) /
                  (2 * scale)
                : 0

            return {
              hasTable: tables.length > 0 && shells.length > 0,
              fitsWidth:
                tables.length > 0 &&
                tables.every((table) => {
                  const rect = table.getBoundingClientRect()
                  const headers = [
                    ...table.querySelectorAll<HTMLTableCellElement>('thead th')
                  ]
                  return (
                    rect.width > 0 &&
                    rect.width >= excerptRect.width * 0.8 &&
                    rect.left >= excerptRect.left - 1 &&
                    rect.right <= excerptRect.right + 1 &&
                    headers.length > 0 &&
                    headers.every((header) => {
                      const headerRect = header.getBoundingClientRect()
                      return (
                        headerRect.width > 0 &&
                        headerRect.left >= excerptRect.left - 1 &&
                        headerRect.right <= excerptRect.right + 1
                      )
                    })
                  )
                }),
              staticPreview:
                shells.length > 0 &&
                shells.every((shell) => {
                  const table = shell.querySelector<HTMLTableElement>('.dt-table')
                  return (
                    !table?.classList.contains('dt-width-locked') &&
                    !shell.querySelector('.dt-sticky-head, .dt-more-toggle, .dt-fade') &&
                    [...shell.querySelectorAll<HTMLElement>('.dt-row')].every(
                      (row) =>
                        getComputedStyle(row).display !== 'none' &&
                        getComputedStyle(row).visibility !== 'collapse'
                    )
                  )
                }),
              tableMark: Boolean(mark),
              markInView,
              centered: !unclamped || Math.abs(centerDelta) <= 2.5,
              scrolled: excerpt.scrollTop > 1
            }
          })

        return {
          count: previews.length,
          allFit: previews.every((preview) => preview.hasTable && preview.fitsWidth),
          allStatic: previews.every((preview) => preview.staticPreview),
          allMarksOk: previews.every(
            (preview) => !preview.tableMark || (preview.markInView && preview.centered)
          ),
          hasTableMark: previews.some((preview) => preview.tableMark && preview.scrolled)
        }
      })
      expect(previews).toSatisfy(
        (previews) =>
          previews.count > 0 &&
          previews.allFit &&
          previews.allStatic &&
          previews.allMarksOk &&
          previews.hasTableMark
      )
    } finally {
      await context.close()
    }
  }
})

test('search table previews keep column geometry, target rows, and deep-link scrolling', async () => {
  for (const [width, mobile] of [
    [1024, false],
    [390, true]
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: 'reduce'
    })

    try {
      await context.addInitScript(() => {
        localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(true))
        localStorage.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('off'))
        localStorage.setItem('preference-effects-v2', 'on')
      })
      await context.route('https://**', (route) => route.abort())
      const page = await context.newPage()
      await page.goto(`${origin}/?q=hayase`)
      const search = page.getByRole('searchbox')
      await search.waitFor()
      if ((await search.inputValue()) !== 'hayase') {
        await search.fill('hayase')
      }
      await page.locator('.result .excerpt .dt-shell').first().waitFor()
      await page.waitForTimeout(600)
      const layout = await page.evaluate(() => {
        const result = [...document.querySelectorAll<HTMLElement>('.result')].find(
          (item) => item.querySelector('.dt-table')
        )!
        const excerpt = result.querySelector<HTMLElement>('.excerpt')!
        const table = result.querySelector<HTMLTableElement>('.dt-table')!
        const excerptRect = excerpt.getBoundingClientRect()
        const headers = [...table.querySelectorAll<HTMLTableCellElement>('thead th')]
        const cells = [
          ...table.querySelectorAll<HTMLTableCellElement>('tbody tr:first-child td')
        ]
        return {
          excerptWidth: excerptRect.width,
          tableWidth: table.getBoundingClientRect().width,
          headers: headers.map((header) => {
            const rect = header.getBoundingClientRect()
            return {
              text: header.textContent?.trim() ?? '',
              width: rect.width,
              height: rect.height,
              left: rect.left,
              right: rect.right
            }
          }),
          cellsInBounds: cells.every((cell) => {
            const rect = cell.getBoundingClientRect()
            return (
              rect.width > 20 &&
              rect.left >= excerptRect.left - 1 &&
              rect.right <= excerptRect.right + 1
            )
          })
        }
      })
      expect(layout.headers.length).toBeGreaterThanOrEqual(4)
      expect(layout.tableWidth).toBeGreaterThanOrEqual(layout.excerptWidth - 4)
      expect(layout.cellsInBounds).toBe(true)
      for (const header of layout.headers) {
        expect(header.text.length).toBeGreaterThan(0)
        expect(header.width).toBeGreaterThan(40)
        expect(header.height).toBeLessThan(80)
      }
    } finally {
      await context.close()
    }
  }

  const rowContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce'
  })

  try {
    await rowContext.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(true))
      localStorage.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('off'))
      localStorage.setItem('preference-effects-v2', 'on')
    })
    await rowContext.route('https://**', (route) => route.abort())
    const page = await rowContext.newPage()
    await page.goto(`${origin}/?q=mihon`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'mihon') {
      await search.fill('mihon')
    }
    await page.locator('.result .excerpt .dt-shell').first().waitFor()
    await page.waitForTimeout(800)
    const rows = await page.evaluate(() => {
      const previews = [
        ...document.querySelectorAll<HTMLElement>(
          '.result[href="/software?t=manga&tb=mihon"] .excerpt'
        )
      ].map((excerpt) => {
        const excerptRect = excerpt.getBoundingClientRect()
        const row = excerpt.querySelector<HTMLElement>(
          '.dt-table tr[data-preview-row-key="mihon"]'
        )
        const marks = [
          ...(row?.querySelectorAll<HTMLElement>('mark[data-markjs="true"]') ?? [])
        ]
        const mark =
          marks.find((node) => !node.closest('.dt-cell-merged, .dt-col-rowspan')) ??
          marks[0]
        const markRect = mark?.getBoundingClientRect()
        const table = excerpt.querySelector<HTMLTableElement>('.dt-table')
        return {
          rowKey: excerpt
            .querySelector('.dt-table [data-preview-row-key]')
            ?.getAttribute('data-preview-row-key'),
          headers: [
            ...(table?.querySelectorAll<HTMLTableCellElement>('thead th') ?? [])
          ].map((header) => {
            const rect = header.getBoundingClientRect()
            return {
              width: rect.width,
              height: rect.height,
              text: header.textContent?.trim() ?? ''
            }
          }),
          scrollTop: excerpt.scrollTop,
          markVisible:
            !mark ||
            (Boolean(markRect) &&
              markRect!.top >= excerptRect.top - 1 &&
              markRect!.bottom <= excerptRect.bottom + 1),
          leakedKeys: excerpt.querySelectorAll(
            '.dt-table [data-row-key], .dt-table [id^="dt-"]'
          ).length
        }
      })
      return previews
    })
    expect(rows.length).toBe(1)
    expect(rows.every((row) => row.rowKey === 'mihon')).toBe(true)
    expect(rows.every((row) => row.leakedKeys === 0)).toBe(true)
    expect(rows.every((row) => row.markVisible)).toBe(true)
    expect(
      rows.every((row) =>
        row.headers.every(
          (header) => header.text.length > 0 && header.width > 40 && header.height < 60
        )
      )
    ).toBe(true)
    expect(
      await rowContext.pages()[0]!.locator('.result[aria-label$="> github.com"]').count()
    ).toBe(0)
  } finally {
    await rowContext.close()
  }

  const navContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'no-preference'
  })

  try {
    await navContext.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(true))
      localStorage.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('off'))
      localStorage.setItem('preference-effects-v2', 'on')
    })
    await navContext.route('https://**', (route) => route.abort())
    const page = await navContext.newPage()
    await page.goto(`${origin}/?q=komikku`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'komikku') {
      await search.fill('komikku')
    }
    await page.locator('#localsearch-item-1').waitFor()
    await page.waitForTimeout(600)
    await page.locator('.result[href*="/nsfw?t=android&tb=komikku"]').first().click()
    await page.waitForURL(/\/nsfw\?t=android&tb=komikku/)
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const row = document.querySelector<HTMLElement>('[data-row-key="komikku"]')
            if (!row) return null
            const rect = row.getBoundingClientRect()
            return {
              top: Math.round(rect.top),
              bottom: Math.round(rect.bottom),
              viewport: innerHeight,
              selectedTab: row
                .closest('.plugin-tabs')
                ?.querySelector('[aria-selected="true"]')
                ?.textContent?.trim()
            }
          }),
        { timeout: 5_000 }
      )
      .toSatisfy(
        (row) =>
          row !== null &&
          row.selectedTab === 'Android' &&
          row.top >= -1 &&
          row.bottom <= row.viewport
      )

    await page.goto(`${origin}/nsfw?t=android&tb=komikku`)
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const row = document.querySelector<HTMLElement>('[data-row-key="komikku"]')
            if (!row) return null
            const rect = row.getBoundingClientRect()
            return {
              top: Math.round(rect.top),
              bottom: Math.round(rect.bottom),
              viewport: innerHeight,
              selectedTab: row
                .closest('.plugin-tabs')
                ?.querySelector('[aria-selected="true"]')
                ?.textContent?.trim()
            }
          }),
        { timeout: 5_000 }
      )
      .toSatisfy(
        (row) =>
          row !== null &&
          row.selectedTab === 'Android' &&
          row.top >= -1 &&
          row.bottom <= row.viewport
      )
  } finally {
    await navContext.close()
  }
})

test('sidebar float site actions also replace navbar actions on pages without a content sidebar', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 },
    colorScheme: 'dark',
    reducedMotion: 'reduce'
  })

  try {
    await context.addInitScript(() => {
      localStorage.setItem('preference-compact-bar', 'on')
      localStorage.setItem('preference-compact-bar-float', 'on')
      localStorage.setItem('preference-compact-bar-pinned', 'on')
    })
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(origin + '/')
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    const actionsFloat = page.locator('.compact-bar-actions')
    await actionsFloat.waitFor({ state: 'visible' })
    await page.evaluate(() => document.fonts.ready)

    expect(await page.locator('.WotakuNav .nav-actions-container').count()).toBe(0)
    expect(
      await actionsFloat
        .getByRole('group', { name: 'Site actions', exact: true })
        .isVisible()
    ).toBe(true)
    expect(await actionsFloat.locator('.nav-action').count()).toBe(5)

    const geometry = await page.evaluate(() => {
      const rail = document.querySelector<HTMLElement>('.compact-bar-rail')!
      const actions = document.querySelector<HTMLElement>('.compact-bar-actions')!
      const railBox = rail.getBoundingClientRect()
      const box = actions.getBoundingClientRect()
      return {
        left: Math.round(box.left),
        width: Math.round(box.width),
        gap: Math.round(box.top - railBox.bottom),
        bottomGap: Math.round(innerHeight - box.bottom)
      }
    })
    expect(geometry).toEqual({
      left: 12,
      width: 58,
      gap: 8,
      bottomGap: 12
    })
  } finally {
    await context.close()
  }
})

test('search previews annotate matched related items with their labels', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce'
  })

  try {
    await context.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(true))
      localStorage.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('off'))
    })
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    await page.goto(`${origin}/?q=tachibk`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'tachibk') await search.fill('tachibk')
    await page.locator('.result[data-related="mihon"] .related-preview-tag').waitFor()

    const preview = await page.evaluate(() => {
      const result = document.querySelector<HTMLElement>('.result[data-related="mihon"]')!
      const excerpt = result.querySelector<HTMLElement>('.excerpt')!
      const row = excerpt.querySelector<HTMLElement>('[data-preview-row-key="mihon"]')!
      const wrapper = row.querySelector<HTMLElement>(
        '.related-wrapper[data-related-id="mihon"]'
      )
      const tag = wrapper?.nextElementSibling as HTMLElement | null
      const path = result.querySelector<HTMLElement>('.search-path')!
      const lastSegment = path.querySelector<HTMLElement>('.search-path-segment.is-last')
      return {
        rowText: row.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        wrapperFound: Boolean(wrapper),
        wrapperBeforeTag: Boolean(
          wrapper && tag?.classList.contains('related-preview-tag')
        ),
        tagText: tag?.textContent?.trim() ?? '',
        tagHighlight: tag?.querySelector('mark')?.textContent?.trim() ?? '',
        relatedIcon: Boolean(wrapper?.querySelector('.related-btn')),
        inlineRelatedIcon: Boolean(
          lastSegment?.firstElementChild?.classList.contains('related-result-icon')
        ),
        trailingRelatedIcon: Boolean(
          result.querySelector('.titles > .related-result-icon')
        )
      }
    })
    expect(preview.wrapperFound).toBe(true)
    expect(preview.relatedIcon).toBe(true)
    expect(preview.wrapperBeforeTag).toBe(true)
    expect(preview.rowText).toContain('Mihon')
    expect(preview.tagText).toBe('Tachibk Viewer')
    expect(preview.tagHighlight.toLowerCase()).toBe('tachibk')
    expect(preview.inlineRelatedIcon).toBe(true)
    expect(preview.trailingRelatedIcon).toBe(false)

    await page.goto(`${origin}/software?t=manga`)
    await page.waitForFunction(
      () => !document.documentElement.classList.contains('mobile-navigation-pending')
    )
    expect(
      await page.locator('.related-wrapper[data-related-id="mihon"]').count()
    ).toBeGreaterThan(0)
    expect(await page.locator('.related-preview-tag').count()).toBe(0)
  } finally {
    await context.close()
  }
})

test('search results show full paths, collapse middle segments, and offer a short-path toggle', async () => {
  const desktop = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce'
  })

  try {
    await desktop.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(false))
    })
    await desktop.route('https://**', (route) => route.abort())
    const page = await desktop.newPage()
    await page.goto(`${origin}/?q=keiyoushi`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'keiyoushi') await search.fill('keiyoushi')
    await page.locator('.result .search-path').first().waitFor()
    await page.waitForFunction(
      () => document.querySelector('.result .search-path')?.clientWidth
    )

    const readPath = (target: typeof page) =>
      target.evaluate(() => {
        const result = document.querySelector<HTMLElement>(
          '.result[href^="/guides/manga/madokami"]'
        )!
        if (!result) throw new Error('Missing Madokami search result')
        const path = result.querySelector<HTMLElement>('.search-path')!
        return {
          segments: [...path.querySelectorAll<HTMLElement>('.search-path-segment')].map(
            (node) => node.textContent?.replace(/\s+/g, ' ').trim() ?? ''
          ),
          ellipsis: Boolean(path.querySelector('.search-path-ellipsis')),
          ariaLabel: result.getAttribute('aria-label'),
          stored: localStorage.getItem('wotaku:local-search-short-path')
        }
      })

    const fullPath = await readPath(page)
    expect(fullPath.segments.slice(0, 3)).toEqual(['Guides', 'Manga', 'Madokami'])
    expect(fullPath.segments.at(-1)).toBe('Keiyoushi repo')
    expect(fullPath.ellipsis).toBe(false)

    const settings = page.getByRole('button', { name: 'Search settings' })
    await settings.click()
    const shortPathGroup = page.getByRole('radiogroup', { name: 'Short path' })
    await shortPathGroup.waitFor()
    expect(
      await shortPathGroup.getByRole('radio', { name: 'Off', exact: true }).isChecked()
    ).toBe(true)
    expect(fullPath.stored).toBe('false')

    await shortPathGroup.getByRole('radio', { name: 'On', exact: true }).click()
    await expect.poll(async () => (await readPath(page)).stored).toBe('true')
    const shortPath = await readPath(page)
    expect(shortPath.segments).not.toContain('Guides')
    expect(shortPath.segments.at(-1)).toBe('Keiyoushi repo')

    await shortPathGroup.getByRole('radio', { name: 'Off', exact: true }).click()
    await expect.poll(async () => (await readPath(page)).segments[0]).toBe('Guides')
  } finally {
    await desktop.close()
  }

  const urlContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce'
  })

  try {
    await urlContext.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-mode', 'url')
    })
    await urlContext.route('https://**', (route) => route.abort())
    const page = await urlContext.newPage()
    await page.goto(`${origin}/?q=keiyoushi`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'keiyoushi') await search.fill('keiyoushi')
    await page.locator('.url-result-card .search-path').first().waitFor()
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.url-result-card .search-path')].some((path) =>
        path.textContent?.includes('Madokami')
      )
    )
    const path = await page.evaluate(() => {
      const result = [...document.querySelectorAll<HTMLElement>('.url-result-card')].find(
        (node) => node.querySelector('.search-path')?.textContent?.includes('Madokami')
      )!
      const path = result.querySelector<HTMLElement>('.search-path')!
      return {
        segments: [...path.querySelectorAll<HTMLElement>('.search-path-segment')].map(
          (node) => node.textContent?.replace(/\s+/g, ' ').trim() ?? ''
        ),
        ariaLabel: result.getAttribute('aria-label')
      }
    })
    expect(path.segments.slice(0, 3)).toEqual(['Guides', 'Manga', 'Madokami'])
    expect(path.segments.at(-1)).toContain('Keiyoushi')
    expect(path.ariaLabel).toContain('Guides > Manga > Madokami')
  } finally {
    await urlContext.close()
  }

  const narrowContext = await browser.newContext({
    viewport: { width: 320, height: 720 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce'
  })

  try {
    await narrowContext.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(false))
    })
    await narrowContext.route('https://**', (route) => route.abort())
    const page = await narrowContext.newPage()
    await page.goto(`${origin}/?q=keiyoushi`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'keiyoushi') await search.fill('keiyoushi')
    await page
      .locator('.result[href^="/guides/manga/madokami"] .search-path-ellipsis')
      .first()
      .waitFor()
    const narrowPath = await page.evaluate(() => {
      const result = document.querySelector<HTMLElement>(
        '.result[href^="/guides/manga/madokami"]'
      )!
      if (!result) throw new Error('Missing Madokami search result')
      const path = result.querySelector<HTMLElement>('.search-path')!
      const segments = [...path.querySelectorAll<HTMLElement>('.search-path-segment')]
      const pathRect = path.getBoundingClientRect()
      return {
        segments: segments.map(
          (node) => node.textContent?.replace(/\s+/g, ' ').trim() ?? ''
        ),
        ellipsis: Boolean(path.querySelector('.search-path-ellipsis')),
        overflow: path.scrollWidth > path.clientWidth + 1,
        segmentsInBounds: segments.every((segment) => {
          const rect = segment.getBoundingClientRect()
          return rect.left >= pathRect.left - 1 && rect.right <= pathRect.right + 1
        })
      }
    })
    expect(narrowPath.ellipsis).toBe(true)
    expect(narrowPath.segments[0]).toBe('Guides')
    expect(narrowPath.segments.at(-1)).toBe('Keiyoushi repo')
    expect(narrowPath.overflow).toBe(false)
    expect(narrowPath.segmentsInBounds).toBe(true)
  } finally {
    await narrowContext.close()
  }
})

test('exact search matches inside tooltips target their rows and mark the tooltip match', async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce'
  })
  const errors: string[] = []

  try {
    await context.addInitScript(() => {
      localStorage.setItem('wotaku:local-search-mode', 'exact')
      localStorage.setItem('wotaku:local-search-detailed-list', JSON.stringify(true))
      localStorage.setItem('wotaku:local-search-excerpt-preload', JSON.stringify('off'))
      localStorage.setItem('preference-effects-v2', 'on')
    })
    await context.route('https://**', (route) => route.abort())
    const page = await context.newPage()
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto(`${origin}/?q=comix`)
    const search = page.getByRole('searchbox')
    await search.waitFor()
    if ((await search.inputValue()) !== 'comix') await search.fill('comix')

    const xcomicResult = page.locator(
      'a.result[href="/nonen/multilingual?tb=xcomic#manga"]'
    )
    const mangafireResult = page.locator(
      'a.result[href="/nonen/multilingual?tb=mangafire#manga"]'
    )
    await xcomicResult.waitFor()
    await mangafireResult.waitFor()
    await xcomicResult.locator('.tooltip-preview-tag').waitFor()
    await xcomicResult.locator('.dt-table mark[data-markjs="true"]').waitFor()

    const preview = await xcomicResult.evaluate((result) => {
      const excerpt = result.querySelector<HTMLElement>('.excerpt')!
      const row = excerpt.querySelector<HTMLElement>('[data-preview-row-key="xcomic"]')!
      const tag = row.querySelector<HTMLElement>('.tooltip-preview-tag')!
      const mark = tag.querySelector<HTMLElement>('mark[data-markjs="true"]')
      const path = result.querySelector<HTMLElement>('.search-path')!
      const lastSegment = path.querySelector<HTMLElement>('.search-path-segment.is-last')
      const tooltipTrigger = row.querySelector<HTMLElement>(
        '.v-popper--theme-wotaku-tooltip, .tooltip-mobile'
      )
      return {
        previewRow: result.getAttribute('data-preview-row'),
        tooltip: result.getAttribute('data-tooltip'),
        indicator: result
          .querySelector<HTMLElement>('[data-tooltip-indicator]')
          ?.getAttribute('title'),
        segments: [...path.querySelectorAll<HTMLElement>('.search-path-segment')].map(
          (segment) => segment.textContent?.replace(/\s+/g, ' ').trim() ?? ''
        ),
        indicatorInLastSegment: Boolean(
          lastSegment?.firstElementChild?.matches('[data-tooltip-indicator]')
        ),
        trailingTooltipIcon: Boolean(
          result.querySelector('.titles > .tooltip-result-icon')
        ),
        rowHighlighted: row.classList.contains('tooltip-preview-row'),
        tooltipTriggerHighlight: tooltipTrigger
          ? getComputedStyle(tooltipTrigger).boxShadow
          : 'none',
        tagText: tag.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        markText: mark?.textContent?.trim().toLowerCase() ?? ''
      }
    })

    expect(preview.previewRow).toBe('xcomic')
    expect(preview.tooltip).toBe('XComic')
    expect(preview.indicator).toBe('Matched in tooltip: XComic')
    expect(preview.segments.slice(-2)).toEqual(['Manga', 'XComic'])
    expect(preview.indicatorInLastSegment).toBe(true)
    expect(preview.trailingTooltipIcon).toBe(false)
    expect(preview.rowHighlighted).toBe(true)
    expect(preview.tooltipTriggerHighlight).toBe('none')
    expect(preview.tagText).toContain('Comix')
    expect(preview.markText).toBe('comix')

    await xcomicResult.click()
    await page.waitForURL(/\/nonen\/multilingual\?tb=xcomic#manga/)
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const row = document.querySelector<HTMLElement>(
              '.WotakuDoc .wotaku-doc [data-row-key="xcomic"]'
            )
            if (!row) return null
            const rect = row.getBoundingClientRect()
            return {
              linked: row.classList.contains('dt-row-linked'),
              selected: row.getAttribute('aria-selected'),
              active: row
                .closest<HTMLElement>('.dt-shell')
                ?.getAttribute('data-active-row'),
              visible: rect.top >= -1 && rect.bottom <= innerHeight
            }
          }),
        { timeout: 5_000 }
      )
      .toEqual({
        linked: true,
        selected: 'true',
        active: 'xcomic',
        visible: true
      })
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})
