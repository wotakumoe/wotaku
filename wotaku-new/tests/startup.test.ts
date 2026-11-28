import { execFile } from 'node:child_process'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { type Browser, chromium } from 'playwright'
import { preview, type PreviewServer } from 'vite'
import { afterAll, beforeAll, expect, test } from 'vitest'

const root = resolve(import.meta.dirname, '..')
let browser: Browser
let server: PreviewServer
let origin: string

beforeAll(async () => {
  await promisify(execFile)(process.execPath, ['src/build/vite/build.ts'], {
    cwd: root,
    env: { ...process.env, CI: '1' },
    maxBuffer: 16 * 1024 * 1024
  })
  server = await preview({
    root,
    configFile: resolve(root, 'vite.config.ts'),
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
})

test('production first paint respects mobile navigation preferences and hydrates working controls', async () => {
  for (const [width, style, colorScheme, announcements] of [
    [393, 'island', 'light', 'on'],
    [393, 'island', 'dark', 'off'],
    [320, 'island', 'light', 'on'],
    [393, 'classic', 'light', 'on'],
    [1280, 'island', 'light', 'on']
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height: 852 },
      hasTouch: width < 768,
      isMobile: width < 768,
      colorScheme,
      reducedMotion: 'reduce'
    })
    await context.addInitScript(
      ({ style, announcements }) => {
        localStorage.setItem('preference-mobile-navigation', style)
        localStorage.setItem('preference-announcements', announcements)
      },
      { style, announcements }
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
      const island = width < 768 && style === 'island'
      expect(await controls.isVisible()).toBe(island)
      expect(await page.locator('.WotakuNav').isVisible()).toBe(!island)
      expect(await page.evaluate(() => innerWidth)).toBe(width)

      if (island) {
        expect(
          await page.getByRole('button', { name: 'Search', exact: true }).isVisible()
        ).toBe(true)
        expect(
          await page
            .getByRole('button', { name: 'Announcements', exact: true })
            .isVisible()
        ).toBe(announcements === 'on')
      }

      release()
      await page.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )
      expect(await controls.isVisible()).toBe(island)
      expect(await page.locator('.WotakuNav').isVisible()).toBe(!island)

      if (island) {
        await controls.getByRole('button', { name: 'Navigation', exact: true }).tap()
        await page.getByRole('dialog', { name: 'Site menu', exact: true }).waitFor()
        await page.getByRole('button', { name: 'Close menu', exact: true }).tap()
        await controls.getByRole('button', { name: 'Search', exact: true }).tap()
        await page.getByRole('searchbox').waitFor()
      }

      expect(errors).toEqual([])
    } finally {
      release()
      await context.close()
    }
  }
})
