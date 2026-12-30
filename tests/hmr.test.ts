import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type Browser, chromium, devices, type Locator, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, expect, test } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const id = `hmr-${randomUUID()}`
const directory = resolve(root, 'src/content', id)
const markdown = resolve(directory, 'index.md')
const component = resolve(directory, 'Probe.vue')
const include = resolve(directory, 'include.md')
const dataFile = resolve(directory, 'value.json')
const variants = resolve(directory, 'variants.md')
let server: ViteDevServer
let browser: Browser
let page: Page

async function waitFor(code: string) {
  const started = performance.now()
  await page.waitForFunction(code, undefined, { timeout: 20000 })
  return performance.now() - started
}

async function readableText(element: Locator, minimum = 4.5) {
  const result = await element.evaluate((el) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    const luminance = (pixels: Uint8ClampedArray) => {
      const linear = [...pixels].slice(0, 3).map((channel) => {
        const value = channel / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
    }
    const ancestors: Element[] = []

    for (let node: Element | null = el; node; node = node.parentElement) {
      ancestors.unshift(node)
    }

    context.fillStyle = '#fff'
    context.fillRect(0, 0, 1, 1)
    let opacity = 1

    for (const node of ancestors) {
      const style = getComputedStyle(node)
      context.fillStyle = style.backgroundColor
      context.fillRect(0, 0, 1, 1)
      opacity *= Number(style.opacity)
    }

    const background = luminance(context.getImageData(0, 0, 1, 1).data)
    const style = getComputedStyle(el)
    context.globalAlpha = opacity
    context.fillStyle = style.color
    context.fillRect(0, 0, 1, 1)
    const foreground = luminance(context.getImageData(0, 0, 1, 1).data)

    return {
      ratio:
        (Math.max(foreground, background) + 0.05) /
        (Math.min(foreground, background) + 0.05),
      decoration: style.textDecorationLine,
      underlineColor: style.textDecorationColor
    }
  })
  expect(result.ratio).toBeGreaterThanOrEqual(minimum)
  return result
}

beforeAll(async () => {
  mkdirSync(directory, { recursive: true })
  writeFileSync(include, 'Included before\n')
  writeFileSync(dataFile, '{"label":"Data before"}')
  writeFileSync(
    resolve(directory, 'state.data.ts'),
    `import { readFileSync } from 'node:fs'
export default { watch: ['./value.json'], load: () => JSON.parse(readFileSync(new URL('./value.json', import.meta.url), 'utf8')) }
`
  )
  writeFileSync(
    component,
    `<script setup>import { data } from './state.data'</script>
<template><strong id="probe">Component before</strong><strong id="data">{{ data.label }}</strong></template>`
  )
  writeFileSync(
    markdown,
    `---\ntitle: HMR probe\npageProperties: false\n---\n<script setup>\nimport { ref } from 'vue'\nimport Probe from './Probe.vue'\nconst count = ref(0)\n</script>\n\n# HMR probe\n\n<button id="counter" @click="count++">Count {{ count }}</button>\n\n<Probe />\n\nMarkdown before wotakuHmrBeforeNeedle\n\n<!--@include: ./include.md-->\n`
  )
  // Grouped `--` build rows still ship in the Kotatsu page. Use UMA as a real
  // Kotatsu example so the repository-variant assertions stay covered.
  writeFileSync(
    variants,
    `---\ntitle: HMR variants\n---\n\n::: extrepo {scheme=kotatsu, manual}\n\n== UMA\n- url: https://github.com/InvalidDavid/UMA\n-- Build A\n- url: https://github.com/InvalidDavid/UMA\n- raw: https://kotatsu-83g.pages.dev/kotatsu/uma.json\n:::\n`
  )
  server = await createServer({
    root,
    configFile: resolve(root, 'vite.config.ts'),
    server: { port: 0 }
  })
  await server.listen()
  const address = server.httpServer!.address()

  if (!address || typeof address === 'string') {
    throw new Error('No test HTTP port')
  }

  browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2
  })
  context.setDefaultTimeout(90000)
  await context.route('https://**', (route) => route.abort())
  page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  try {
    await page.goto(`http://localhost:${address.port}/${id}`)
  } catch (error) {
    console.error(
      await page.evaluate(
        '({url:location.href,body:document.body.innerText.slice(0,500),resources:performance.getEntriesByType("resource").slice(-10).map(r=>r.name)})'
      )
    )
    console.error(errors)
    throw error
  }

  await page.locator('#counter').waitFor()
  await waitFor(`location.pathname === ${JSON.stringify(`/${id}/`)}`)
  await page.evaluate(`window.__hmrSentinel=${JSON.stringify(id)}`)
}, 120000)

afterAll(async () => {
  try {
    await browser?.close()
  } finally {
    await server?.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('Markdown and Vue HMR preserve the browser and local component state', async () => {
  await page.click('#counter')
  expect(await page.textContent('#counter')).toBe('Count 1')
  await page.click('.nav-actions button[aria-label="Search"]')
  await page.locator('#localsearch-input').waitFor()
  await page.fill('#localsearch-input', 'wotakuHmrBeforeNeedle')
  await waitFor(
    `document.querySelector('#localsearch-item-1')?.textContent.includes('HMR probe')`
  )
  await waitFor(
    `document.querySelector('.result .excerpt')?.textContent.includes('wotakuHmrBeforeNeedle')`
  )
  await page.keyboard.press('Escape')
  const markdownStarted = performance.now()
  writeFileSync(
    markdown,
    readFileSync(markdown, 'utf8').replace(
      'Markdown before wotakuHmrBeforeNeedle',
      'Markdown after wotakuHmrAfterNeedle'
    )
  )
  await waitFor(
    `document.querySelector('.wotaku-doc')?.textContent.includes('Markdown after')`
  )
  expect(await page.evaluate('window.__hmrSentinel')).toBe(id)
  expect(await page.textContent('#counter')).toBe('Count 1')
  const markdownMs = performance.now() - markdownStarted

  await page.click('.nav-actions button[aria-label="Search"]')
  await page.locator('#localsearch-input').waitFor()
  await page.fill('#localsearch-input', 'wotakuHmrAfterNeedle')
  await waitFor(
    `document.querySelector('#localsearch-item-1')?.textContent.includes('HMR probe')`
  )
  await page.keyboard.press('Escape')

  writeFileSync(include, 'Included after\n')
  await waitFor(
    `document.querySelector('.wotaku-doc')?.textContent.includes('Included after')`
  )
  expect(await page.textContent('#counter')).toBe('Count 1')

  const componentStarted = performance.now()
  writeFileSync(
    component,
    readFileSync(component, 'utf8').replace('Component before', 'Component after')
  )
  await waitFor(`document.querySelector('#probe')?.textContent === 'Component after'`)
  expect(await page.evaluate('window.__hmrSentinel')).toBe(id)
  expect(await page.textContent('#counter')).toBe('Count 1')
  const componentMs = performance.now() - componentStarted

  writeFileSync(markdown, readFileSync(markdown, 'utf8').replace('ref(0)', 'ref(7)'))
  await waitFor(`document.querySelector('#counter')?.textContent === 'Count 7'`)
  expect(await page.evaluate('window.__hmrSentinel')).toBe(id)

  writeFileSync(dataFile, '{"label":"Data after"}')
  await waitFor(`document.querySelector('#data')?.textContent === 'Data after'`)
  expect(await page.evaluate('window.__hmrSentinel')).toBe(id)

  writeFileSync(
    markdown,
    readFileSync(markdown, 'utf8').replace('title: HMR probe', 'title: Updated HMR title')
  )
  await waitFor(`document.title.startsWith('Updated HMR title')`)
  expect(await page.evaluate('window.__hmrSentinel')).toBe(id)
  console.log(
    JSON.stringify({
      markdownMs,
      componentMs,
      fullReloads: 0,
      templateState: 'Count 1',
      scriptState: 'Count 7'
    })
  )
}, 90000)

test('new and removed dev pages update without reloading the reading session', async () => {
  const added = resolve(directory, 'added.md')
  const href = `/${id}/added`
  writeFileSync(added, `# Added page probe\n\n[Return to probe](/${id}/)\n`)
  writeFileSync(markdown, readFileSync(markdown, 'utf8') + `\n[Added page](${href})\n`)
  await page.getByRole('link', { name: 'Added page', exact: true }).waitFor()
  await page.getByRole('link', { name: 'Added page', exact: true }).click()
  await page.locator('.wotaku-doc h1').filter({ hasText: 'Added page probe' }).waitFor()
  expect(await page.evaluate('window.__hmrSentinel')).toBe(id)

  await page.getByRole('link', { name: 'Return to probe', exact: true }).click()
  await page.locator('#counter').waitFor()
  rmSync(added)
  writeFileSync(markdown, readFileSync(markdown, 'utf8') + '\nDeletion processed\n')
  await waitFor(
    `document.querySelector('.wotaku-doc')?.textContent.includes('Deletion processed')`
  )
  await page.getByRole('link', { name: 'Added page', exact: true }).click()
  await page.getByText('404', { exact: true }).waitFor()
  expect(await page.evaluate('window.__hmrSentinel')).toBe(id)
})

test('mobile menu preferences stay exclusive, persist, and use native drawers', async () => {
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 844 }
  })
  await context.route('https://**', (route) => route.abort())
  const mobile = await context.newPage()
  const errors: string[] = []
  mobile.on('pageerror', (error) => errors.push(error.message))
  const origin = new URL(page.url()).origin
  const controls = mobile.getByRole('group', { name: 'Mobile site controls' })
  const navigation = controls.getByRole('button', { name: 'Navigation', exact: true })
  const settingsAction = controls.getByRole('button', { name: 'Settings', exact: true })
  const menu = mobile.getByRole('dialog', { name: 'Navigation', exact: true })
  const settings = mobile.getByRole('dialog', { name: 'Settings', exact: true })
  const preferences = settings.getByRole('region', {
    name: 'Mobile navigation',
    exact: true
  })

  try {
    await mobile.goto(origin + '/websites')
    await navigation.click()
    await menu.waitFor()
    expect(
      await menu
        .getByRole('button', { name: /Close menu|Expand menu|Reduce menu/ })
        .count()
    ).toBe(0)
    const bounds = (await menu.boundingBox())!
    expect(bounds.y).toBeGreaterThan(0)
    expect(bounds.x).toBe(0)
    expect(Math.round(bounds.width)).toBe(390)
    await mobile.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    expect(await navigation.evaluate((el) => el === document.activeElement)).toBe(true)

    await settingsAction.click()
    await settings.waitFor()
    expect(await settings.getByRole('tab').allTextContents()).toEqual([
      'Look',
      'Layout',
      'Others'
    ])
    expect(await preferences.count()).toBe(0)
    await settings.getByRole('tab', { name: 'Layout', exact: true }).click()
    await preferences.waitFor()
    expect(
      await preferences.getByRole('radio', { name: 'Classic', exact: true }).count()
    ).toBe(0)
    expect(
      await preferences.getByRole('radio', { name: 'Underlay', exact: true }).count()
    ).toBe(0)
    expect(
      await preferences.getByRole('radio', { name: 'Floating', exact: true }).count()
    ).toBe(0)
    expect(
      await preferences.getByRole('radio', { name: 'Full screen', exact: true }).count()
    ).toBe(0)
    const floatingOn = preferences.getByRole('radio', {
      name: 'Floating Navbar On',
      exact: true
    })
    expect(await floatingOn.isChecked()).toBe(true)
    await preferences
      .getByRole('radio', { name: 'Floating Navbar Off', exact: true })
      .check()
    expect(await floatingOn.isChecked()).toBe(false)
    const tabsOption = preferences.getByRole('radio', { name: 'Tabs', exact: true })
    expect(await tabsOption.isChecked()).toBe(true)
    await tabsOption.check()
    expect(
      await preferences.getByRole('radio', { name: 'Combined', exact: true }).isChecked()
    ).toBe(false)
    await mobile.keyboard.press('Escape')
    await settings.waitFor({ state: 'hidden' })
    expect(await settingsAction.evaluate((el) => el === document.activeElement)).toBe(
      true
    )
    expect(
      await mobile.evaluate(() =>
        document.documentElement.classList.contains('mobile-nav-bar')
      )
    ).toBe(true)
    const bar = (await controls.boundingBox())!
    expect(bar.x).toBe(0)
    expect(Math.round(bar.width)).toBe(390)
    const gearBox = (await mobile
      .locator('.mobile-island .nav-settings-mobile')
      .boundingBox())!
    expect(Math.round(gearBox.width)).toBe(40)
    expect(Math.round(gearBox.height)).toBe(40)

    await navigation.click()
    const pageTab = menu.getByRole('tab', { name: 'On this page', exact: true })
    await pageTab.waitFor()
    expect(await menu.getByRole('tab').allTextContents()).toEqual([
      'All pages',
      'On this page'
    ])
    const underline = () =>
      menu.evaluate((dialog) => {
        const indicator = dialog.querySelector<HTMLElement>('.tabs-indicator')!
        const active = dialog.querySelector<HTMLElement>(
          '.mobile-navigation-tabs [role="tab"][data-state="active"]'
        )!
        const i = indicator.getBoundingClientRect()
        const t = active.getBoundingClientRect()
        return {
          inset: Math.round(i.left - t.left),
          width: Math.round(t.width - i.width)
        }
      })
    await expect.poll(underline).toEqual({ inset: 12, width: 24 })
    await menu.getByRole('tab', { name: 'All pages', exact: true }).focus()
    await mobile.keyboard.press('ArrowRight')
    expect(await pageTab.getAttribute('aria-selected')).toBe('true')
    await expect.poll(underline).toEqual({ inset: 12, width: 24 })
    const mobileIndicator = menu.locator('.tabs-indicator')
    expect(await mobileIndicator.getAttribute('aria-hidden')).toBe('true')
    expect(
      await mobileIndicator.evaluate((el) => ({
        position: getComputedStyle(el).position,
        height: getComputedStyle(el).height,
        transition: getComputedStyle(el).transitionDuration,
        left: el.style.left,
        width: el.style.width
      }))
    ).toMatchObject({
      position: 'absolute',
      height: '2px',
      transition: '0s',
      left: expect.stringMatching(/px$/),
      width: expect.stringMatching(/px$/)
    })
    const toc = menu.getByRole('navigation', {
      name: 'On this page',
      exact: true
    })
    await toc.waitFor()
    expect(await toc.getByRole('link').allTextContents()).toEqual([
      'Anime',
      'Manga',
      'Novels',
      'Live Action',
      'Tokusatsu',
      'Comics'
    ])
    await mobile.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })

    await mobile.reload()
    await controls.waitFor()
    expect(
      await mobile.evaluate(() =>
        document.documentElement.classList.contains('mobile-nav-bar')
      )
    ).toBe(true)
    await mobile.getByRole('button', { name: 'Navigation', exact: true }).click()
    expect(await menu.getByRole('tab').count()).toBe(2)
    await mobile.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })

    // The bar keeps its shape while it slides away on scroll.
    const island = mobile.locator('.mobile-island')
    await mobile.evaluate(() => window.scrollTo(0, 400))
    await mobile.waitForFunction(() =>
      document.querySelector('.mobile-island')?.classList.contains('hidden')
    )
    expect(Math.round((await island.boundingBox())!.width)).toBe(390)
    expect(await island.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('0px')
    await mobile.evaluate(() => window.scrollTo(0, 0))
    await mobile.waitForFunction(
      () => !document.querySelector('.mobile-island')?.classList.contains('hidden')
    )

    // A stale classic preference cannot bring back the old navigation.
    await mobile.evaluate(() =>
      localStorage.setItem('preference-mobile-navigation', 'classic')
    )
    await mobile.reload()
    await controls.waitFor()
    expect(await controls.isVisible()).toBe(true)
    expect(await mobile.locator('.WotakuNav').isVisible()).toBe(false)

    await mobile.setViewportSize({ width: 1280, height: 900 })
    await mobile.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    )
    expect(await controls.count()).toBe(0)
    expect(
      await mobile.getByRole('region', { name: 'Mobile navigation', exact: true }).count()
    ).toBe(0)
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})

test('mobile navigation shows the active page TOC, preserves reading position and keeps desktop actions', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  })
  await context.route('https://**', (route) => route.abort())
  const mobile = await context.newPage()
  const errors: string[] = []
  mobile.on('pageerror', (error) => errors.push(error.message))
  const origin = new URL(page.url()).origin
  const controls = mobile.getByRole('group', { name: 'Mobile site controls' })
  const navigation = controls.getByRole('button', {
    name: 'Navigation',
    exact: true
  })
  const dialog = mobile.getByRole('dialog', {
    name: 'Navigation',
    exact: true
  })
  const settings = mobile.getByRole('dialog', {
    name: 'Settings',
    exact: true
  })
  const closeSettings = async () => {
    await mobile.keyboard.press('Escape')
    if (await settings.isVisible()) await mobile.keyboard.press('Escape')
    await settings.waitFor({ state: 'hidden' })
  }

  try {
    await mobile.goto(origin + '/websites')
    await mobile.locator('#anime').waitFor()
    expect(
      await mobile
        .getByRole('navigation', {
          name: 'Sidebar Navigation',
          exact: true
        })
        .count()
    ).toBe(0)
    await navigation.click()
    expect(await dialog.getByRole('tab').allTextContents()).toEqual([
      'All pages',
      'On this page'
    ])
    await dialog.getByRole('tab', { name: 'On this page', exact: true }).click()
    const toc = dialog.getByRole('navigation', { name: 'On this page' })
    await toc.waitFor()
    expect(await toc.getByRole('link').allTextContents()).toEqual([
      'Anime',
      'Manga',
      'Novels',
      'Live Action',
      'Tokusatsu',
      'Comics'
    ])
    expect(await toc.getByRole('button', { name: /Bookmark/ }).count()).toBe(0)
    expect(await mobile.locator('.toc-bookmark-btn').count()).toBe(0)
    await toc.getByRole('link', { name: /^Manga/ }).click()
    await dialog.waitFor({ state: 'hidden' })
    await mobile.waitForFunction(() => location.hash === '#manga')
    const heading = await mobile.locator('#manga').boundingBox()
    expect(heading!.y).toBeGreaterThanOrEqual(0)
    expect(heading!.y + heading!.height).toBeLessThan(422)
    await mobile
      .getByRole('button', { name: 'Section actions for Manga', exact: true })
      .tap()
    const sectionSheet = mobile.getByRole('dialog', { name: 'Manga', exact: true })
    await sectionSheet.waitFor()
    await sectionSheet.getByRole('button', { name: 'Bookmark Manga', exact: true }).tap()
    await sectionSheet.waitFor({ state: 'hidden' })

    await mobile.evaluate(() => window.scrollTo(0, 650))
    await mobile.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    )
    await controls.waitFor({ state: 'hidden' })
    await mobile.evaluate(() => window.scrollTo(0, 620))
    await mobile.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    )
    expect(await controls.count()).toBe(0)
    await mobile.evaluate(() => window.scrollTo(0, 590))
    await controls.waitFor()

    for (const y of [606, 593, 610, 595]) {
      await mobile.evaluate((y) => window.scrollTo(0, y), y)
      await mobile.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      )
      expect(await controls.isVisible()).toBe(true)
    }

    await mobile.evaluate(() => window.scrollTo(0, 470))
    await controls.waitFor()
    await navigation.click()
    await dialog.waitFor()
    expect(await mobile.evaluate(() => scrollY)).toBe(470)
    await mobile.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    expect(await mobile.evaluate(() => scrollY)).toBe(470)
    expect(await navigation.evaluate((el) => el === document.activeElement)).toBe(true)

    const settingsAction = controls.getByRole('button', {
      name: 'Settings',
      exact: true
    })
    expect(
      await controls.getByRole('button', { name: /Switch to .* theme/ }).count()
    ).toBe(0)
    await settingsAction.click()
    await settings.waitFor()
    expect(await settings.getByRole('tab').allTextContents()).toEqual([
      'Look',
      'Layout',
      'Others'
    ])
    const lookTab = settings.getByRole('tab', { name: 'Look', exact: true })
    const layoutTab = settings.getByRole('tab', { name: 'Layout', exact: true })
    await lookTab.focus()
    await mobile.keyboard.press('ArrowRight')
    expect(await layoutTab.getAttribute('aria-selected')).toBe('true')
    const underline = () =>
      settings.evaluate((dialog) => {
        const indicator = dialog.querySelector<HTMLElement>('.tabs-indicator')!
        const active = dialog.querySelector<HTMLElement>(
          '[role="tab"][data-state="active"]'
        )!
        const i = indicator.getBoundingClientRect()
        const t = active.getBoundingClientRect()
        return {
          inset: Math.round(i.left - t.left),
          width: Math.round(t.width - i.width)
        }
      })
    // The underline glides to the selected tab instead of jumping between them.
    await expect.poll(underline).toEqual({ inset: 12, width: 24 })
    const settingsIndicator = settings.locator('.tabs-indicator')
    expect(await settingsIndicator.getAttribute('aria-hidden')).toBe('true')
    expect(
      await settingsIndicator.evaluate((el) => ({
        position: getComputedStyle(el).position,
        height: getComputedStyle(el).height,
        transition: getComputedStyle(el).transitionDuration,
        left: el.style.left,
        width: el.style.width
      }))
    ).toMatchObject({
      position: 'absolute',
      height: '2px',
      transition: '0s',
      left: expect.stringMatching(/px$/),
      width: expect.stringMatching(/px$/)
    })
    const tabGap = await settings.locator('.settings-tabs').evaluate((el) => ({
      height: getComputedStyle(el, '::after').height,
      gapBackground: getComputedStyle(el, '::after').backgroundColor,
      tabsBackground: getComputedStyle(el).backgroundColor
    }))
    expect(tabGap.height).toBe('12px')
    expect(tabGap.gapBackground).toBe(tabGap.tabsBackground)
    await settings
      .getByRole('heading', { name: 'Navigation Layout', exact: true })
      .waitFor()
    await settings
      .getByRole('heading', { name: 'Floating Navbar', exact: true })
      .waitFor()
    await settings.getByRole('heading', { name: 'Compact Table', exact: true }).waitFor()
    const compactTable = settings.getByRole('radiogroup', {
      name: 'Compact Table',
      exact: true
    })
    const compactTableOn = compactTable.getByRole('radio', {
      name: 'On',
      exact: true
    })
    const compactTableOff = compactTable.getByRole('radio', {
      name: 'Off',
      exact: true
    })
    expect(await compactTableOn.isChecked()).toBe(true)
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-compact-table'),
          active: document.documentElement.classList.contains('compact-table'),
          tables: [...document.querySelectorAll('.dt-table')].every((table) =>
            table.classList.contains('dt-table-compact')
          )
        }))
      )
      .toEqual({ stored: null, active: true, tables: true })
    await compactTableOff.check()
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-compact-table'),
          active: document.documentElement.classList.contains('compact-table'),
          tables: [...document.querySelectorAll('.dt-table')].every(
            (table) => !table.classList.contains('dt-table-compact')
          )
        }))
      )
      .toEqual({ stored: 'off', active: false, tables: true })
    await compactTableOn.check()
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-compact-table'),
          active: document.documentElement.classList.contains('compact-table'),
          tables: [...document.querySelectorAll('.dt-table')].every((table) =>
            table.classList.contains('dt-table-compact')
          )
        }))
      )
      .toEqual({ stored: 'on', active: true, tables: true })
    await settings
      .getByRole('heading', { name: 'Alternating Row Colors', exact: true })
      .waitFor()
    const striped = settings.getByRole('radiogroup', {
      name: 'Alternating Row Colors',
      exact: true
    })
    const stripedOff = striped.getByRole('radio', { name: 'Off', exact: true })
    const stripedOn = striped.getByRole('radio', { name: 'On', exact: true })
    expect(await stripedOff.isChecked()).toBe(true)
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-table-striped'),
          active: document.documentElement.classList.contains('table-striped')
        }))
      )
      .toEqual({ stored: null, active: false })
    await stripedOn.check()
    await expect
      .poll(() =>
        mobile.evaluate(() => {
          const cell = document.querySelector<HTMLElement>(
            '.dt-row-striped > .dt-cell:not([rowspan])'
          )
          const normal = document.querySelector<HTMLElement>(
            '.dt-row:not(.dt-row-striped) > .dt-cell:not([rowspan])'
          )
          return {
            stored: localStorage.getItem('preference-table-striped'),
            active: document.documentElement.classList.contains('table-striped'),
            cellBg: cell ? getComputedStyle(cell).backgroundColor : null,
            normalBg: normal ? getComputedStyle(normal).backgroundColor : null
          }
        })
      )
      .toMatchObject({ stored: 'on', active: true })
    expect(
      await mobile.evaluate(() => {
        const cell = document.querySelector<HTMLElement>(
          '.dt-row-striped > .dt-cell:not([rowspan])'
        )
        const normal = document.querySelector<HTMLElement>(
          '.dt-row:not(.dt-row-striped) > .dt-cell:not([rowspan])'
        )
        if (!cell || !normal) return null
        return (
          getComputedStyle(cell).backgroundColor !==
          getComputedStyle(normal).backgroundColor
        )
      })
    ).toBe(true)
    await stripedOff.check()
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-table-striped'),
          active: document.documentElement.classList.contains('table-striped')
        }))
      )
      .toEqual({ stored: 'off', active: false })
    expect(await settings.getByRole('radio', { name: 'Dark', exact: true }).count()).toBe(
      0
    )
    await settings.getByRole('tab', { name: 'Others', exact: true }).click()
    await expect.poll(underline).toEqual({ inset: 12, width: 24 })
    await settings.getByRole('heading', { name: 'Effects', exact: true }).waitFor()
    expect(
      await settings.getByRole('heading', { name: 'Favicons', exact: true }).count()
    ).toBe(0)
    await lookTab.click()
    await expect.poll(underline).toEqual({ inset: 12, width: 24 })
    await settings.getByRole('heading', { name: 'Favicons', exact: true }).waitFor()
    const darkTheme = settings.getByRole('radio', {
      name: 'Dark',
      exact: true
    })
    const deviceTheme = settings.getByRole('radio', {
      name: 'Device',
      exact: true
    })
    const lightTheme = settings.getByRole('radio', {
      name: 'Light',
      exact: true
    })
    expect(await deviceTheme.isChecked()).toBe(true)
    await darkTheme.check()
    expect(await darkTheme.isChecked()).toBe(true)
    expect(await mobile.locator('html').getAttribute('class')).toContain('dark')
    expect(await mobile.evaluate(() => scrollY)).toBe(470)
    await lightTheme.check()
    await mobile.emulateMedia({ colorScheme: 'dark' })
    expect(await mobile.locator('html').getAttribute('class')).not.toContain('dark')
    await deviceTheme.check()
    await mobile.waitForFunction(() =>
      document.documentElement.classList.contains('dark')
    )
    await mobile.emulateMedia({ colorScheme: 'light' })
    await mobile.waitForFunction(
      () => !document.documentElement.classList.contains('dark')
    )
    await lightTheme.check()

    const help = settings.getByRole('button', {
      name: 'About Accent Color',
      exact: true
    })
    await help.click()
    const accentHelp = mobile.locator('[role="tooltip"]:visible').filter({
      hasText: 'Sets the accent color'
    })
    await accentHelp.waitFor()
    await mobile.keyboard.press('Escape')
    await accentHelp.waitFor({ state: 'hidden' })
    expect(await settings.isVisible()).toBe(true)
    const background = settings.getByRole('radiogroup', {
      name: 'Accent Background',
      exact: true
    })
    const backgroundOff = background.getByRole('radio', {
      name: 'Off',
      exact: true
    })
    await backgroundOff.focus()
    await mobile.keyboard.press('ArrowLeft')
    expect(
      await background.getByRole('radio', { name: 'On', exact: true }).isChecked()
    ).toBe(true)
    const tint = settings.getByRole('slider', {
      name: 'Tint Intensity',
      exact: true
    })
    await tint.waitFor()
    await mobile.waitForTimeout(300)
    expect(await tint.getAttribute('aria-valuenow')).toBe('60')
    await tint.focus()
    await mobile.keyboard.press('ArrowRight')
    expect(await tint.getAttribute('aria-valuenow')).toBe('61')
    expect(await tint.getAttribute('aria-valuetext')).toBe('61%')
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-accent-bg-strength'),
          tinted: document.documentElement.hasAttribute('data-accent-bg'),
          intensity: document.documentElement.style.getPropertyValue(
            '--wotaku-accent-bg-intensity'
          )
        }))
      )
      .toEqual({ stored: '61', tinted: true, intensity: '0.61' })

    const box = await tint.boundingBox()
    expect(box).not.toBeNull()
    const centerY = box!.y + box!.height / 2
    await mobile.mouse.move(box!.x + box!.width / 2, centerY)
    await mobile.mouse.down()
    await mobile.mouse.move(box!.x + box!.width - 2, centerY, { steps: 6 })
    await expect.poll(() => tint.getAttribute('aria-valuenow')).toBe('100')
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-accent-bg-strength'),
          intensity: document.documentElement.style.getPropertyValue(
            '--wotaku-accent-bg-intensity'
          ),
          scrubbing: document.documentElement.classList.contains('accent-tint-scrubbing')
        }))
      )
      .toEqual({ stored: '61', intensity: '1', scrubbing: true })
    await mobile.mouse.up()
    expect(await tint.getAttribute('aria-valuetext')).toBe('100%')
    await expect
      .poll(() =>
        mobile.evaluate(() => ({
          stored: localStorage.getItem('preference-accent-bg-strength'),
          intensity: document.documentElement.style.getPropertyValue(
            '--wotaku-accent-bg-intensity'
          ),
          scrubbing: document.documentElement.classList.contains('accent-tint-scrubbing')
        }))
      )
      .toEqual({ stored: '100', intensity: '1', scrubbing: false })

    await backgroundOff.focus()
    await mobile.keyboard.press('ArrowRight')
    expect(await backgroundOff.isChecked()).toBe(true)
    await closeSettings()
    expect(await settingsAction.evaluate((el) => el === document.activeElement)).toBe(
      true
    )

    await mobile.reload()
    await mobile.locator('#anime').waitFor()
    await mobile.evaluate(() => window.scrollTo(0, 0))
    await settingsAction.click()
    await mobile.locator('.WotakuLocalSearchBox').waitFor({
      state: 'attached'
    })
    await darkTheme.waitFor()
    await closeSettings()
    expect(errors).toEqual([])

    const narrowContext = await browser.newContext({
      ...devices['Pixel 7'],
      viewport: { width: 320, height: 568 }
    })
    await narrowContext.route('https://**', (route) => route.abort())

    try {
      const narrow = await narrowContext.newPage()
      await narrow.goto(origin + '/faq')
      await narrow.getByRole('button', { name: 'Settings', exact: true }).tap()
      const narrowDialog = narrow.getByRole('dialog', {
        name: 'Settings',
        exact: true
      })
      await narrowDialog.waitFor()
      await narrow.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          )
      )
      const narrowBounds = (await narrowDialog.boundingBox())!
      expect(narrowBounds.x).toBeGreaterThanOrEqual(0)
      expect(narrowBounds.x + narrowBounds.width).toBeLessThanOrEqual(320)
      expect(await narrow.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    } finally {
      await narrowContext.close()
    }

    await controls.getByRole('button', { name: 'Bookmarks', exact: true }).click()
    const bookmarks = mobile.getByRole('dialog', {
      name: 'Bookmarks',
      exact: true
    })
    await bookmarks.getByRole('link', { name: 'Manga', exact: true }).waitFor()
    await mobile.keyboard.press('Escape')
    await bookmarks.waitFor({ state: 'hidden' })
    await navigation.click()
    await dialog.waitFor()
    await mobile.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await controls.getByRole('button', { name: 'Search', exact: true }).click()
    await mobile.getByRole('searchbox').waitFor()
    const searchAction = mobile.locator('.nav-action--search .nav-action-btn')
    expect(
      await searchAction.evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      })
    ).toBe(false)
    await mobile.keyboard.press('Escape')
    await mobile.getByRole('searchbox').waitFor({ state: 'hidden' })

    await mobile.goto(origin + '/guides/manga/madokami')
    await navigation.click()
    await dialog.getByRole('tab', { name: 'On this page', exact: true }).click()
    await dialog.getByRole('navigation', { name: 'On this page' }).waitFor()
    expect(
      await dialog
        .getByRole('link', { name: 'Creating Account', exact: true })
        .isVisible()
    ).toBe(true)
    await mobile.setViewportSize({ width: 1280, height: 720 })
    await dialog.waitFor({ state: 'hidden' })
    expect(await controls.count()).toBe(0)
    expect(await mobile.getByRole('group', { name: 'Site actions' }).count()).toBe(1)
    expect(await mobile.getByRole('group', { name: 'Site actions' }).isVisible()).toBe(
      true
    )
    expect(await mobile.getByRole('button', { name: /Switch to .* theme/ }).count()).toBe(
      0
    )
    await mobile.setViewportSize({ width: 820, height: 1180 })
    await expect.poll(() => controls.isVisible()).toBe(true)
    expect(await mobile.locator('.reading-tools').isVisible()).toBe(false)
    const tabletNavigation = (await controls
      .getByRole('button', { name: 'Navigation', exact: true })
      .boundingBox())!
    expect(Math.round(tabletNavigation.width)).toBe(48)
    expect(Math.round(tabletNavigation.height)).toBe(48)
    expect(
      Math.round(
        (await controls.locator('.mobile-island-navigation-icon').boundingBox())!.width
      )
    ).toBe(20)
    await controls.getByRole('button', { name: 'Navigation', exact: true }).click()
    await dialog.waitFor()
    const tabletSheet = (await dialog.boundingBox())!
    expect(Math.round(tabletSheet.width)).toBe(410)
    expect(Math.round(tabletSheet.x)).toBe(205)
    await dialog.getByRole('tab', { name: 'On this page', exact: true }).click()
    await dialog.getByRole('navigation', { name: 'On this page' }).waitFor()
    await mobile.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })

    await mobile.setViewportSize({ width: 960, height: 900 })
    await expect.poll(() => mobile.locator('.reading-tools').isVisible()).toBe(true)
    expect(await controls.isVisible()).toBe(false)
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
}, 90000)

test('desktop settings theme control keeps device mode live and synchronized', async () => {
  const origin = new URL(page.url()).origin
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    colorScheme: 'light'
  })
  await context.route('https://**', (route) => route.abort())
  const desktop = await context.newPage()
  const errors: string[] = []
  desktop.on('pageerror', (error) => errors.push(error.message))

  const state = () =>
    desktop.evaluate(() => ({
      stored: localStorage.getItem('wotaku-theme-appearance'),
      appearance: document.documentElement.dataset.appearance,
      dark: document.documentElement.classList.contains('dark'),
      scheme: getComputedStyle(document.documentElement).colorScheme
    }))

  try {
    await desktop.goto(origin + '/websites')
    const actions = desktop.getByRole('group', { name: 'Site actions', exact: true })
    await actions.waitFor()
    expect(
      await actions.getByRole('button', { name: /Switch to .* theme/ }).count()
    ).toBe(0)

    const settingsButton = actions.locator('.settings-menu-flyout > .button')
    await settingsButton.click()
    const menu = desktop.locator('.settings-menu-flyout .WotakuMenu')
    await menu.waitFor({ state: 'visible' })
    expect(await menu.getByRole('tab').allTextContents()).toEqual([
      'Look',
      'Layout',
      'Others'
    ])
    const lookTab = menu.getByRole('tab', { name: 'Look', exact: true })
    const layoutTab = menu.getByRole('tab', { name: 'Layout', exact: true })
    const underline = () =>
      menu.evaluate((menu) => {
        const indicator = menu.querySelector<HTMLElement>('.tabs-indicator')!
        const active = menu.querySelector<HTMLElement>(
          '.settings-menu-tabs [role="tab"][data-state="active"]'
        )!
        const i = indicator.getBoundingClientRect()
        const t = active.getBoundingClientRect()
        return {
          inset: Math.round(i.left - t.left),
          width: Math.round(t.width - i.width),
          height: Math.round(i.height)
        }
      })
    await expect.poll(underline).toEqual({ inset: 12, width: 24, height: 2 })
    await layoutTab.click()
    await expect.poll(underline).toEqual({ inset: 12, width: 24, height: 2 })
    await menu.getByRole('heading', { name: 'Bookmarks', exact: true }).waitFor()
    await menu.getByRole('heading', { name: 'Sidebar Style', exact: true }).waitFor()
    await menu.getByRole('heading', { name: 'Compact Table', exact: true }).waitFor()
    await lookTab.click()
    await expect.poll(underline).toEqual({ inset: 12, width: 24, height: 2 })

    const theme = menu.getByRole('radiogroup', { name: 'Theme', exact: true })
    const darkTheme = theme.getByRole('radio', { name: 'Dark', exact: true })
    const lightTheme = theme.getByRole('radio', { name: 'Light', exact: true })
    const deviceTheme = theme.getByRole('radio', { name: 'Device', exact: true })

    expect(await deviceTheme.isChecked()).toBe(true)
    await expect.poll(state).toEqual({
      stored: 'auto',
      appearance: 'auto',
      dark: false,
      scheme: 'light'
    })

    // Device mode follows live system changes.
    await desktop.emulateMedia({ colorScheme: 'dark' })
    await expect.poll(state).toEqual({
      stored: 'auto',
      appearance: 'auto',
      dark: true,
      scheme: 'dark'
    })

    await lightTheme.click()
    await expect.poll(state).toEqual({
      stored: 'light',
      appearance: 'light',
      dark: false,
      scheme: 'light'
    })
    await desktop.emulateMedia({ colorScheme: 'light' })
    await expect.poll(state).toEqual({
      stored: 'light',
      appearance: 'light',
      dark: false,
      scheme: 'light'
    })

    await darkTheme.click()
    await expect.poll(state).toEqual({
      stored: 'dark',
      appearance: 'dark',
      dark: true,
      scheme: 'dark'
    })

    await deviceTheme.click()
    await desktop.emulateMedia({ colorScheme: 'dark' })
    await expect.poll(state).toEqual({
      stored: 'auto',
      appearance: 'auto',
      dark: true,
      scheme: 'dark'
    })

    // Device mode persists across reloads.
    await desktop.reload()
    await desktop.getByRole('group', { name: 'Site actions', exact: true }).waitFor()
    await expect.poll(state).toEqual({
      stored: 'auto',
      appearance: 'auto',
      dark: true,
      scheme: 'dark'
    })
    await expect
      .poll(() =>
        desktop.evaluate(() =>
          document.documentElement.classList.contains('appearance-switching')
        )
      )
      .toBe(false)

    await desktop
      .getByRole('group', { name: 'Site actions', exact: true })
      .locator('.settings-menu-flyout > .button')
      .click()
    const reopenMenu = desktop.locator('.settings-menu-flyout .WotakuMenu')
    await reopenMenu.waitFor({ state: 'visible' })
    await reopenMenu.getByRole('button', { name: 'About Theme', exact: true }).click()
    const help = desktop
      .getByRole('tooltip')
      .filter({ hasText: 'Device follows your system or browser appearance' })
    await help.waitFor()
    await desktop.keyboard.press('Escape')
    await help.waitFor({ state: 'hidden' })
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
}, 90000)

test('tint intensity slider drops rubber motion when effects are off', async () => {
  const origin = new URL(page.url()).origin
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  })

  try {
    await context.route('https://**', (route) => route.abort())
    await context.addInitScript(() => {
      localStorage.setItem('preference-accent-bg', 'true')
      localStorage.setItem('preference-accent-bg-strength', '50')
      localStorage.setItem('preference-effects-v2', 'off')
    })
    const mobile = await context.newPage()
    await mobile.goto(origin + '/websites')
    await mobile.getByRole('button', { name: 'Settings', exact: true }).click()
    const settings = mobile.getByRole('dialog', { name: 'Settings', exact: true })
    await settings.waitFor()
    const tint = settings.getByRole('slider', { name: 'Tint Intensity', exact: true })
    await tint.waitFor()
    expect(await tint.getAttribute('data-no-effects')).toBe('')

    const box = (await tint.boundingBox())!
    const thumb = tint.locator('.wotaku-slider__thumb')
    await mobile.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await mobile.mouse.down()
    expect(await thumb.evaluate((el) => (el as HTMLElement).style.transform)).toContain(
      'scale(1, 1)'
    )
    await mobile.mouse.move(box.x + box.width - 2, box.y + box.height / 2, {
      steps: 4
    })
    await mobile.mouse.up()
    await expect.poll(() => tint.getAttribute('aria-valuenow')).toBe('100')
  } finally {
    await context.close()
  }
}, 60000)

test('back-to-top threshold uses the slider and is available on desktop', async () => {
  const origin = new URL(page.url()).origin
  const context = await browser.newContext({
    viewport: { width: 1280, height: 852 }
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const desktop = await context.newPage()
    await desktop.goto(origin + '/guides/manga/madokami')
    await desktop.getByRole('button', { name: 'Settings', exact: true }).click()
    const menu = desktop.locator('.settings-menu-flyout')
    await menu.getByRole('tab', { name: 'Others', exact: true }).click()
    const threshold = menu.getByRole('slider', { name: 'Show Arrow at', exact: true })
    await threshold.waitFor()
    expect(await threshold.getAttribute('aria-valuenow')).toBe('40')
    await threshold.focus()
    await desktop.keyboard.press('ArrowRight')
    expect(await threshold.getAttribute('aria-valuenow')).toBe('41')
    expect(await threshold.getAttribute('aria-valuetext')).toBe('41%')
    await expect
      .poll(() =>
        desktop.evaluate(() =>
          localStorage.getItem('preference-mobile-go-to-top-progress-v2')
        )
      )
      .toBe('41')

    const box = (await threshold.boundingBox())!
    await desktop.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await desktop.mouse.down()
    await desktop.mouse.move(box.x + box.width - 2, box.y + box.height / 2, {
      steps: 6
    })
    await expect.poll(() => threshold.getAttribute('aria-valuenow')).toBe('100')
    await expect
      .poll(() =>
        desktop.evaluate(() =>
          localStorage.getItem('preference-mobile-go-to-top-progress-v2')
        )
      )
      .toBe('41')
    await desktop.mouse.up()
    await expect
      .poll(() =>
        desktop.evaluate(() =>
          localStorage.getItem('preference-mobile-go-to-top-progress-v2')
        )
      )
      .toBe('100')
    await desktop.keyboard.press('Escape')

    await desktop.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight)
    )
    const backToTop = desktop.getByRole('button', { name: 'Back to top', exact: true })
    await expect.poll(() => backToTop.getAttribute('aria-hidden')).toBe('false')
    await backToTop.click()
    await expect.poll(() => desktop.evaluate(() => window.scrollY)).toBe(0)
  } finally {
    await context.close()
  }
}, 90000)

test('reading typography loads Inter locally and keeps code monospace', async () => {
  const context = await browser.newContext()

  try {
    await context.route('https://**', (route) => route.abort())
    const reader = await context.newPage()
    await reader.goto(new URL('/guides/manga/cubari', page.url()).href)
    await reader.getByText('# Comic metadata', { exact: true }).waitFor()
    const typography = await reader.evaluate(async () => {
      await document.fonts.ready
      const italic = await document.fonts.load('italic 400 16px Inter')

      return {
        body: getComputedStyle(document.body).fontFamily,
        code: getComputedStyle(document.querySelector('pre code')!).fontFamily,
        regularLoaded: [...document.fonts].some(
          (font) =>
            font.family === 'Inter' && font.style === 'normal' && font.status === 'loaded'
        ),
        italicLoaded: italic.some((font) => font.status === 'loaded')
      }
    })
    expect(typography.body.split(',')[0]).toBe('Inter')
    expect(typography.code).toContain('monospace')
    expect(typography.code).not.toContain('Inter')
    expect(typography.regularLoaded).toBe(true)
    expect(typography.italicLoaded).toBe(true)
  } finally {
    await context.close()
  }
})

test('callouts, pager, guide code, and Install retain contrast across appearances', async () => {
  const origin = new URL(page.url()).origin

  for (const colorScheme of ['light', 'dark'] as const) {
    for (const accent of ['ayanami', 'suisei', 'fubuki']) {
      const context = await browser.newContext({ colorScheme, reducedMotion: 'reduce' })

      try {
        await context.route('https://**', (route) => route.abort())
        await context.addInitScript((accent) => {
          localStorage.setItem('preference-accent-color', accent)
          localStorage.setItem('preference-accent-bg', 'true')
          localStorage.setItem('preference-accent-bg-strength', '100')
        }, accent)
        const reader = await context.newPage()
        await reader.goto(origin + '/software')
        const callout = reader
          .getByRole('link', {
            name: 'All the extensions can be found here',
            exact: true
          })
          .first()
        await readableText(callout)
        const calloutText = reader
          .getByText('All the extensions can be found here', {
            exact: true
          })
          .first()
        const cue = await readableText(calloutText)
        expect(cue.decoration).toBe('underline')
        expect(cue.underlineColor).not.toBe('rgba(0, 0, 0, 0)')
        const color = await callout.evaluate((el) => getComputedStyle(el).color)
        await callout.hover()
        await readableText(callout)
        expect(await callout.evaluate((el) => getComputedStyle(el).color)).toBe(color)

        const pager = reader.getByRole('navigation', { name: 'Pager', exact: true })
        const previous = pager.getByText('Websites', { exact: true })
        const next = pager.getByText('Misc-sites', { exact: true })

        for (const title of [previous, next]) {
          await title.scrollIntoViewIfNeeded()
          await readableText(title)
          await title.hover()
          await readableText(title)
        }

        await reader.goto(origin + '/websites')
        const warning = reader.locator('.wotaku-doc details').filter({
          has: reader.getByText('Before we start', { exact: true })
        })
        await warning.locator('summary').click()
        await readableText(warning.locator('summary'))

        await reader.goto(origin + '/guides/manga/madokami')
        await reader.getByRole('tab', { name: 'FMD 2', exact: true }).click()
        await readableText(reader.getByText('.webp', { exact: true }))

        await reader.goto(origin + '/guides/manga/cubari')
        const comment = reader.getByText('# Comic metadata', { exact: true })
        await comment.scrollIntoViewIfNeeded()
        expect(await comment.isVisible()).toBe(true)
        await readableText(comment)

        await reader.goto(origin + '/ext/mihon')
        await readableText(reader.locator('.ext-btn-install').first())
      } finally {
        await context.close()
      }
    }
  }
}, 90000)

test('directory cards expose destinations as keyboard-accessible links', async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })

  try {
    await context.route('https://**', (route) => route.abort())
    const reader = await context.newPage()
    await reader.goto(new URL('/ext/', page.url()).href)
    const mihon = reader.getByRole('main').getByRole('link', {
      name: 'Mihon',
      exact: true
    })
    await mihon.waitFor()
    expect(await mihon.getAttribute('href')).toBe('/ext/mihon')
    await mihon.focus()
    await reader.keyboard.press('Tab')
    await reader.keyboard.press('Shift+Tab')
    expect(await mihon.evaluate((el) => el === document.activeElement)).toBe(true)
    expect(await mihon.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe(
      'none'
    )
    await reader.keyboard.press('Enter')
    await reader.waitForURL('**/ext/mihon')
    await reader
      .getByRole('main')
      .getByRole('heading', { name: /^Mihon/, level: 2 })
      .waitFor()
    expect(await reader.title()).toContain('Mihon')
  } finally {
    await context.close()
  }
})

test('informational link tooltips support keyboard focus and pointer inspection', async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })

  try {
    await context.route('https://**', (route) => route.abort())
    const reader = await context.newPage()
    await reader.goto(new URL('/software', page.url()).href)
    const source = reader.getByRole('link', { name: 'Source Code', exact: true }).first()
    await source.waitFor()
    await source.focus()
    await reader.keyboard.press('Tab')
    await reader.keyboard.press('Shift+Tab')
    const tooltip = reader.getByRole('tooltip', { name: 'Source Code', exact: true })
    await tooltip.waitFor()
    expect(await source.evaluate((el) => el === document.activeElement)).toBe(true)
    await reader.keyboard.press('Escape')
    await tooltip.waitFor({ state: 'hidden' })
    expect(await source.evaluate((el) => el === document.activeElement)).toBe(true)

    await reader.keyboard.press('Tab')
    await source.hover()
    await tooltip.waitFor()
    await tooltip.hover()
    await reader.waitForFunction(
      () => document.querySelector('[role="tooltip"]:hover') !== null
    )
    expect(await tooltip.count()).toBe(1)
    await reader.keyboard.press('Escape')
    await tooltip.waitFor({ state: 'hidden' })

    await source.hover()
    await tooltip.waitFor()
    await reader.mouse.move(10, 300)
    await tooltip.waitFor({ state: 'hidden' })
    await source.focus()
    await tooltip.waitFor()
    await reader.keyboard.press('Tab')
    await tooltip.waitFor({ state: 'hidden' })
  } finally {
    await context.close()
  }
})

test('search fields keep their names after typing and remain readable on phones', async () => {
  for (const width of [393, 1280]) {
    const context = await browser.newContext({
      ...(width === 393 ? devices['iPhone 13'] : {}),
      viewport: { width, height: 852 },
      reducedMotion: 'reduce'
    })

    try {
      await context.route('https://**', (route) => route.abort())
      const reader = await context.newPage()
      await reader.goto(new URL('/ext/mihon', page.url()).href)
      const extensions = reader.getByRole('textbox', { name: 'Search all extensions' })
      await extensions.waitFor()

      if (width === 393) {
        expect(
          await extensions.evaluate((el) =>
            Number.parseFloat(getComputedStyle(el).fontSize)
          )
        ).toBeGreaterThanOrEqual(16)
      }

      await extensions.fill('nonexistent-extension-afk')
      expect(await extensions.inputValue()).toBe('nonexistent-extension-afk')
      expect(await extensions.count()).toBe(1)
      await reader.getByRole('button', { name: 'Clear search', exact: true }).click()
      expect(await extensions.inputValue()).toBe('')

      await reader.goto(new URL('/ext/mana', page.url()).href)
      await reader.locator('.theme-repos input').waitFor()
      const themes = reader.getByRole('textbox', { name: 'Search themes', exact: true })
      expect(await themes.count()).toBe(1)

      if (width === 393) {
        expect(
          await themes.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize))
        ).toBeGreaterThanOrEqual(16)
      }

      await themes.fill('nonexistent-theme-afk')
      expect(await themes.inputValue()).toBe('nonexistent-theme-afk')
      expect(await themes.count()).toBe(1)
      await reader
        .locator('.theme-repos')
        .getByRole('button', { name: 'Clear search', exact: true })
        .click()
      expect(await themes.inputValue()).toBe('')

      await reader.goto(new URL('/software', page.url()).href)
      await reader.getByRole('button', { name: 'Search', exact: true }).first().click()
      const search = reader.getByRole('searchbox', { name: 'Search', exact: true })
      await readableText(reader.getByText('Looking for something?', { exact: true }))
      await search.fill('nonexistent-extension-afk')
      const noResults = reader.getByText("Couldn't find anything, try again?", {
        exact: true
      })
      await noResults.waitFor()
      await readableText(noResults)
      await search.fill('KOReader')
      expect(await search.inputValue()).toBe('KOReader')
      expect(await search.count()).toBe(1)
      await reader.getByRole('button', { name: 'Search settings', exact: true }).click()
      const help = reader.getByRole('button', { name: 'Search mode help' })
      await help.waitFor()
      await reader.waitForTimeout(200)
      await readableText(help, 3)
      const target = (await help.boundingBox())!
      expect(target.width).toBeGreaterThanOrEqual(24)
      expect(target.height).toBeGreaterThanOrEqual(24)
      await help.click()
      await reader.getByText('Choose how queries are matched against content.').waitFor()
      await reader.keyboard.press('Escape')
      await reader.keyboard.press('Escape')
    } finally {
      await context.close()
    }
  }
})

test('repository actions identify their repository and variant on phones and desktop', async () => {
  for (const width of [393, 1280]) {
    const context = await browser.newContext({
      ...(width === 393 ? devices['iPhone 13'] : {}),
      viewport: { width, height: 852 },
      permissions: ['clipboard-read', 'clipboard-write'],
      reducedMotion: 'reduce'
    })

    try {
      await context.route('https://**', (route) => route.abort())
      const reader = await context.newPage()
      await reader.goto(new URL('/ext/mihon', page.url()).href)
      await reader.locator('.ext-repo-row').first().waitFor()
      const install = reader.getByRole('link', { name: 'Install Keiyoushi', exact: true })
      expect(await install.count()).toBe(1)
      expect(await install.getAttribute('href')).toBe(
        'mihon://extension-store?url=https://raw.githubusercontent.com/keiyoushi/extensions/repo/index.pb'
      )
      await reader
        .getByRole('button', { name: 'Copy Keiyoushi URL', exact: true })
        .click()
      expect(await reader.evaluate(() => navigator.clipboard.readText())).toBe(
        'https://raw.githubusercontent.com/keiyoushi/extensions/repo/index.pb'
      )
      expect(await reader.getByRole('status').allTextContents()).toContain(
        'Copied to clipboard'
      )
      const session = await context.newCDPSession(reader)
      const { targetInfo } = await session.send('Target.getTargetInfo')

      for (const allowWithoutSanitization of [false, true]) {
        await session.send('Browser.setPermission', {
          permission: { name: 'clipboard-write', allowWithoutSanitization },
          setting: 'denied',
          origin: new URL(reader.url()).origin,
          browserContextId: targetInfo.browserContextId
        })
      }

      await reader
        .getByRole('button', { name: 'Copy Keiyoushi URL', exact: true })
        .click()
      const failure = reader.getByRole('status').filter({ hasText: "Couldn't copy." })
      await failure.waitFor()
      expect(await failure.isVisible()).toBe(true)
      await context.clearPermissions()
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await reader
        .getByRole('button', { name: 'Copy Keiyoushi URL', exact: true })
        .click()
      expect(await failure.count()).toBe(0)
      expect(await reader.evaluate(() => navigator.clipboard.readText())).toBe(
        'https://raw.githubusercontent.com/keiyoushi/extensions/repo/index.pb'
      )
      expect(await reader.getByRole('status').allTextContents()).toContain(
        'Copied to clipboard'
      )
      const browse = reader.getByRole('button', {
        name: 'Browse Keiyoushi extensions',
        exact: true
      })
      expect(await browse.getAttribute('aria-expanded')).toBe('false')
      await browse.click()
      expect(await browse.getAttribute('aria-expanded')).toBe('true')
      await browse.click()
      expect(await browse.getAttribute('aria-expanded')).toBe('false')

      await reader.goto(new URL(`/${id}/variants`, page.url()).href)
      const copyVariant = reader.getByRole('button', {
        name: 'Copy UMA (Build A) URL',
        exact: true
      })
      await copyVariant.waitFor()
      await copyVariant.click()
      expect(await reader.evaluate(() => navigator.clipboard.readText())).toBe(
        'https://kotatsu-83g.pages.dev/kotatsu/uma.json'
      )
      expect(await reader.getByRole('status').allTextContents()).toContain(
        'Copied to clipboard'
      )
      expect(
        await reader
          .getByRole('link', { name: 'Install UMA (Build A)', exact: true })
          .count()
      ).toBe(0)
    } finally {
      await context.close()
    }
  }
})

test('repository filters return keyboard focus after selection and nested dismissal', async () => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })

  try {
    await context.route('https://**', (route) => route.abort())
    const reader = await context.newPage()
    await reader.goto(new URL('/ext/mihon', page.url()).href)
    const filters = reader.getByRole('button', { name: 'Filters', exact: true })
    await filters.waitFor()
    await filters.focus()
    await reader.keyboard.press('Enter')
    const language = reader.getByRole('button', {
      name: 'Language: All languages',
      exact: true
    })
    await language.waitFor()
    expect(await language.evaluate((el) => el === document.activeElement)).toBe(true)
    await reader.keyboard.press('Enter')
    const languages = reader.getByRole('listbox', { name: 'Language', exact: true })
    await languages.waitFor()
    await languages.getByRole('option', { name: 'English', exact: true }).focus()
    await reader.keyboard.press('Enter')
    const selected = reader.getByRole('button', {
      name: 'Language: English',
      exact: true
    })
    await selected.waitFor()
    expect(await selected.evaluate((el) => el === document.activeElement)).toBe(true)
    expect(await filters.getAttribute('aria-expanded')).toBe('true')

    await reader.keyboard.press('Enter')
    await languages.waitFor()
    await reader.keyboard.press('Escape')
    await languages.waitFor({ state: 'hidden' })
    expect(await filters.getAttribute('aria-expanded')).toBe('true')
    expect(await selected.evaluate((el) => el === document.activeElement)).toBe(true)
    await reader.keyboard.press('Escape')
    expect(await filters.getAttribute('aria-expanded')).toBe('false')
    expect(await filters.evaluate((el) => el === document.activeElement)).toBe(true)
  } finally {
    await context.close()
  }
})

test('phone filter menus use the shared drawer and return focus', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce'
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const reader = await context.newPage()

    await reader.goto(new URL('/ext/mihon', page.url()).href)
    const repoFilters = reader.locator('.ext-settings .ext-settings-btn')
    await repoFilters.waitFor()
    expect(await repoFilters.getAttribute('aria-haspopup')).toBe('dialog')
    await repoFilters.tap()

    const repoSheet = reader.getByRole('dialog', { name: 'Filters', exact: true })
    await repoSheet.waitFor()
    expect(await reader.locator('.ext-settings-menu').count()).toBe(0)
    expect(await repoSheet.evaluate((el) => !el.closest('[aria-hidden="true"]'))).toBe(
      true
    )

    const language = repoSheet.getByRole('button', {
      name: 'Language: All languages',
      exact: true
    })
    await expect
      .poll(() => language.evaluate((el) => el === document.activeElement))
      .toBe(true)
    await language.tap()
    const languages = repoSheet.getByRole('listbox', { name: 'Language', exact: true })
    await languages.waitFor()
    await languages.getByRole('option', { name: 'English', exact: true }).tap()
    const selected = repoSheet.getByRole('button', {
      name: 'Language: English',
      exact: true
    })
    await selected.waitFor()
    expect(await repoSheet.isVisible()).toBe(true)
    expect(await repoFilters.getAttribute('aria-expanded')).toBe('true')

    await repoSheet.getByRole('button', { name: 'Close filters', exact: true }).tap()
    await repoSheet.waitFor({ state: 'hidden' })
    expect(await repoFilters.getAttribute('aria-expanded')).toBe('false')
    await expect
      .poll(() => repoFilters.evaluate((el) => el === document.activeElement))
      .toBe(true)

    await reader.goto(new URL('/ext/mana', page.url()).href)
    const themeFilters = reader.locator('.theme-settings .theme-settings-btn')
    await themeFilters.waitFor()
    expect(await themeFilters.getAttribute('aria-haspopup')).toBe('dialog')
    await themeFilters.tap()

    const themeSheet = reader.getByRole('dialog', { name: 'Filters', exact: true })
    await themeSheet.waitFor()
    expect(await reader.locator('.theme-settings-menu').count()).toBe(0)
    const mainColors = themeSheet.getByRole('radio', {
      name: 'Main colors only',
      exact: true
    })
    const allColors = themeSheet.getByRole('radio', { name: 'All colors', exact: true })
    await expect
      .poll(() => mainColors.evaluate((el) => el === document.activeElement))
      .toBe(true)
    await allColors.tap()
    expect(await allColors.getAttribute('aria-checked')).toBe('true')
    await themeSheet.getByRole('button', { name: 'Close filters', exact: true }).tap()
    await themeSheet.waitFor({ state: 'hidden' })
    await expect
      .poll(() => themeFilters.evaluate((el) => el === document.activeElement))
      .toBe(true)
  } finally {
    await context.close()
  }
})

test('cross-app choices stay readable while comparing supported repositories', async () => {
  const payload = {
    version: 1,
    repos: {
      aniyomi: { name: 'Aniyomi', icon: null, href: '/ext/aniyomi' },
      mihon: { name: 'Mihon', icon: null, href: '/ext/mihon' }
    },
    apps: [
      {
        id: 'animetail',
        name: 'Animetail',
        platforms: ['and'],
        icon: null,
        repos: ['aniyomi'],
        notes: []
      },
      {
        id: 'anymex',
        name: 'Anymex',
        platforms: ['and', 'ios', 'win', 'app', 'lin'],
        icon: null,
        repos: ['aniyomi', 'mihon'],
        notes: []
      }
    ]
  }

  for (const width of [393, 1280]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      const context = await browser.newContext({
        ...(width < 768 ? devices['iPhone 13'] : {}),
        viewport: { width, height: 852 },
        colorScheme,
        reducedMotion: 'reduce'
      })

      try {
        await context.route('https://**', (route) => route.abort())
        await context.route(
          'https://wotaku-ext.duckling.workers.dev/data.json',
          (route) => route.fulfill({ json: payload })
        )
        const reader = await context.newPage()
        await reader.goto(new URL('/ext/', page.url()).href)
        const animetail = reader.getByRole('button', { name: /Animetail/ })
        const anymex = reader.getByRole('button', { name: /Anymex/ })
        await animetail.waitFor()
        expect(
          await animetail.getByRole('img', { name: 'Android', exact: true }).count()
        ).toBe(1)

        for (const platform of ['Android', 'iOS / iPadOS', 'Windows', 'MacOS', 'Linux']) {
          expect(
            await anymex.getByRole('img', { name: platform, exact: true }).count()
          ).toBe(1)
        }

        await readableText(anymex.getByText('Anymex', { exact: true }))
        await readableText(anymex.getByText('2 types', { exact: true }))
        if (width < 768) await animetail.tap()
        else await animetail.click()
        await reader.getByRole('region', { name: 'Animetail supported repos' }).waitFor()
        await readableText(anymex.getByText('Anymex', { exact: true }))
        await readableText(anymex.getByText('2 types', { exact: true }))
        if (width < 768) await anymex.tap()
        else await anymex.click()
        const details = reader.getByRole('region', { name: 'Anymex supported repos' })
        await details.waitFor()
        await readableText(animetail.getByText('Animetail', { exact: true }))
        await readableText(animetail.getByText('1 type', { exact: true }))
        expect(
          await details.getByRole('link', { name: /Mihon/ }).getAttribute('href')
        ).toBe('/ext/mihon')
        await details.getByRole('button', { name: 'Close', exact: true }).focus()
        await reader.keyboard.press('Enter')
        await details.waitFor({ state: 'hidden' })
        expect(await anymex.evaluate((el) => el === document.activeElement)).toBe(true)
        await reader.keyboard.press('Enter')
        await details.waitFor()
        await details.getByRole('link', { name: /Mihon/ }).focus()
        await reader.keyboard.press('Escape')
        await details.waitFor({ state: 'hidden' })
        expect(await anymex.evaluate((el) => el === document.activeElement)).toBe(true)
      } finally {
        await context.close()
      }
    }
  }
})

test('Escape closes Bookmarks and returns focus to its trigger', async () => {
  for (const width of [393, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 852 } })

    try {
      await context.route('https://**', (route) => route.abort())
      const reader = await context.newPage()
      await reader.goto(new URL('/software', page.url()).href)
      const trigger = reader.getByRole('button', { name: 'Bookmarks', exact: true })
      const bookmarks = reader.getByRole('dialog', { name: 'Bookmarks', exact: true })

      for (const saved of [false, true]) {
        if (saved) {
          await reader.evaluate(() =>
            localStorage.setItem(
              'wotaku-bookmarks',
              JSON.stringify([{ title: 'Android', anchor: 'android', path: '/software' }])
            )
          )
          await reader.reload()
        }

        await trigger.focus()
        await reader.keyboard.press('Enter')
        await bookmarks.waitFor()

        if (saved) {
          await bookmarks.getByRole('link', { name: 'Android', exact: true }).focus()
        }

        await reader.keyboard.press('Escape')
        expect(await trigger.getAttribute('aria-expanded')).toBe('false')
        await bookmarks.waitFor({ state: 'hidden' })
        expect(await trigger.evaluate((el) => el === document.activeElement)).toBe(true)
      }
    } finally {
      await context.close()
    }
  }
})

test('guide code copying keeps keyboard focus after feedback resets', async () => {
  const context = await browser.newContext({
    permissions: ['clipboard-read', 'clipboard-write']
  })

  try {
    await context.route('https://**', (route) => route.abort())
    const reader = await context.newPage()
    await reader.goto(new URL('/guides/manga/cubari', page.url()).href)
    await reader.getByRole('tab', { name: 'Metadata', exact: true }).click()
    const metadata = reader
      .getByRole('tabpanel')
      .filter({ hasText: 'The given metadata' })
    const copy = metadata.getByRole('button', { name: /Copy Code|Copied/ })
    await copy.focus()
    await reader.keyboard.press('Enter')
    expect(await reader.evaluate(() => navigator.clipboard.readText())).toBe(
      'title: Comic Title\ndescription: Comic Description\nartist: Artist Name\nauthor: Author Name\ncover: https://example.com/image.jpg\ngroups: Uploader Name'
    )
    await reader.waitForTimeout(2200)
    expect(await copy.evaluate((el) => el === document.activeElement)).toBe(true)
  } finally {
    await context.close()
  }
})

test('guide code copying reports denied permission and allows retry', async () => {
  for (const width of [393, 1280]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      const context = await browser.newContext({
        ...(width === 393 ? devices['iPhone 13'] : {}),
        viewport: { width, height: 852 },
        colorScheme,
        permissions: ['clipboard-read', 'clipboard-write'],
        reducedMotion: 'reduce'
      })

      try {
        await context.route('https://**', (route) => route.abort())
        const reader = await context.newPage()
        const errors: string[] = []
        reader.on('pageerror', (error) => errors.push(error.message))
        await reader.goto(new URL('/guides/manga/cubari', page.url()).href)
        await reader.getByRole('tab', { name: 'Metadata', exact: true }).click()
        const metadata = reader
          .getByRole('tabpanel')
          .filter({ hasText: 'The given metadata' })
        const copy = metadata.getByRole('button', { name: /Copy Code|Copied/ })
        await copy.focus()
        await reader.keyboard.press('Enter')
        const session = await context.newCDPSession(reader)
        const { targetInfo } = await session.send('Target.getTargetInfo')

        for (const allowWithoutSanitization of [false, true]) {
          await session.send('Browser.setPermission', {
            permission: { name: 'clipboard-write', allowWithoutSanitization },
            setting: 'denied',
            origin: new URL(reader.url()).origin,
            browserContextId: targetInfo.browserContextId
          })
        }

        await reader.keyboard.press('Enter')
        const failure = metadata.getByRole('status').filter({ hasText: "Couldn't copy." })
        await failure.waitFor({ timeout: 3000 })
        expect(await failure.textContent()).toBe(
          "Couldn't copy. Select the code and copy it manually."
        )
        await reader.waitForTimeout(2200)
        expect(await failure.isVisible()).toBe(true)
        await readableText(failure)
        const failureBox = (await failure.boundingBox())!
        expect(failureBox.y).toBeGreaterThanOrEqual(0)
        // scrollIntoView aligns to the viewport bottom, and Chromium can report
        // a subpixel (e.g. 852.3125) overshoot at deviceScaleFactor 2.
        expect(failureBox.y + failureBox.height).toBeLessThanOrEqual(853)
        expect(await copy.evaluate((el) => el === document.activeElement)).toBe(true)
        expect(errors).toEqual([])
        await context.clearPermissions()
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await reader.keyboard.press('Enter')
        expect(await reader.evaluate(() => navigator.clipboard.readText())).toBe(
          'title: Comic Title\ndescription: Comic Description\nartist: Artist Name\nauthor: Author Name\ncover: https://example.com/image.jpg\ngroups: Uploader Name'
        )
        expect(await failure.count()).toBe(0)
        expect(await metadata.getByRole('status').textContent()).toBe(
          'Copied to clipboard'
        )
      } finally {
        await context.close()
      }
    }
  }
}, 90000)

test('browser history follows pages and reading tabs without invisible stops', async () => {
  const origin = new URL(page.url()).origin

  for (const width of [393, 1280]) {
    const context = await browser.newContext({
      ...(width === 393 ? devices['iPhone 13'] : {}),
      viewport: { width, height: 852 },
      reducedMotion: 'reduce'
    })

    try {
      await context.route('https://**', (route) => route.abort())
      const reader = await context.newPage()

      for (const route of ['/guides/manga/cubari', '/software']) {
        await reader.goto(origin + route)
        await reader.getByRole('button', { name: 'Search', exact: true }).first().click()
        const search = reader.getByRole('searchbox', { name: 'Search', exact: true })
        await search.waitFor()
        await reader.keyboard.press('Escape')
        await search.waitFor({ state: 'hidden' })
      }

      await reader.goBack()
      await reader.waitForURL('**/guides/manga/cubari', { timeout: 5000 })
      const metadata = reader.getByRole('tab', { name: 'Metadata', exact: true })
      const folders = reader.getByRole('tab', { name: 'Files and folders', exact: true })
      await metadata.click()
      await reader.waitForURL('**?t=metadata')
      await reader.reload()
      await reader.waitForFunction(
        () =>
          document
            .querySelector('[role="tab"][data-tab-anchor="metadata"]')
            ?.getAttribute('aria-selected') === 'true'
      )
      await folders.click()
      await reader.waitForURL('**?t=files-and-folders')
      await reader.goBack()
      await reader.waitForURL('**?t=metadata')
      await reader.waitForFunction(
        () =>
          document
            .querySelector('[role="tab"][data-tab-anchor="metadata"]')
            ?.getAttribute('aria-selected') === 'true',
        undefined,
        { timeout: 5000 }
      )
      expect(await metadata.getAttribute('aria-selected')).toBe('true')
      expect(
        await reader.getByText('groups: Uploader Name', { exact: true }).isVisible()
      ).toBe(true)
      await reader.goForward()
      await reader.waitForURL('**?t=files-and-folders')
      await reader.waitForFunction(
        () =>
          document
            .querySelector('[role="tab"][data-tab-anchor="files-and-folders"]')
            ?.getAttribute('aria-selected') === 'true'
      )
      expect(await folders.getAttribute('aria-selected')).toBe('true')

      await reader.keyboard.press('/')
      const search = reader.getByRole('searchbox', { name: 'Search', exact: true })
      await search.waitFor()
      await reader.goBack()
      await search.waitFor({ state: 'hidden' })
      await reader.waitForURL('**?t=metadata')
      await reader.waitForFunction(
        () =>
          document
            .querySelector('[role="tab"][data-tab-anchor="metadata"]')
            ?.getAttribute('aria-selected') === 'true'
      )
      expect(await metadata.getAttribute('aria-selected')).toBe('true')
    } finally {
      await context.close()
    }
  }
}, 90000)

test('settings backup exports and imports preferences, sliders, home cards, and bookmarks', async () => {
  const origin = new URL(page.url()).origin
  const backup = {
    format: 'wotaku-settings',
    version: 1,
    settings: {
      appearance: 'dark',
      accentColor: 'asuka',
      accentBackground: true,
      accentBackgroundStrength: 73,
      favicons: true,
      effects: false,
      bookmarksEnabled: true,
      compactBar: true,
      compactBarFloat: true,
      compactBarPinned: true,
      compactTable: false,
      tableStriped: true,
      mobileNavTabs: true,
      mobileNavPinned: true,
      mobileNavFloating: false,
      goToTopEnabled: true,
      goToTopProgress: 67,
      searchMode: 'fuzzy',
      searchHighlight: 'solid',
      searchSaveHistory: true,
      searchPreload: 'all',
      searchRibbon: 'tabs',
      searchDetailedList: false,
      homeCards: ['tools', 'websites'],
      homeCardColumns: 'max',
      homeCardView: 'mini'
    },
    bookmarks: [{ title: 'Tools', path: '/tools', anchor: 'tools' }]
  }

  for (const width of [390, 1280]) {
    const context = await browser.newContext({
      ...(width < 960 ? devices['iPhone 13'] : {}),
      viewport: { width, height: 844 },
      permissions: ['clipboard-read', 'clipboard-write'],
      reducedMotion: 'reduce'
    })

    try {
      await context.route('https://**', (route) => route.abort())
      const reader = await context.newPage()
      const errors: string[] = []
      reader.on('pageerror', (error) => errors.push(error.message))

      const openSettings = async () => {
        if (width < 960) {
          await reader.evaluate(() => window.scrollTo(0, 0))
          const controls = reader.getByRole('group', { name: 'Mobile site controls' })
          await controls.getByRole('button', { name: 'Settings', exact: true }).click()
          const dialog = reader.getByRole('dialog', { name: 'Settings', exact: true })
          await dialog.waitFor()
          return dialog
        }

        const actions = reader.getByRole('group', { name: 'Site actions', exact: true })
        await actions.locator('.settings-menu-flyout > .button').click()
        const menu = reader.locator('.settings-menu-flyout .WotakuMenu')
        await menu.waitFor({ state: 'visible' })
        return menu
      }

      await reader.goto(origin + '/websites')
      let settings = await openSettings()
      await settings.getByRole('tab', { name: 'Others', exact: true }).click()
      await settings
        .getByRole('heading', { name: 'Settings Backup', exact: true })
        .waitFor()
      const exportButton = settings.getByRole('button', { name: 'Export', exact: true })
      const importButton = settings.getByRole('button', { name: 'Import', exact: true })
      await exportButton.waitFor()
      await importButton.waitFor()

      await reader.evaluate(
        (text) => navigator.clipboard.writeText(text),
        JSON.stringify(backup)
      )
      await importButton.click()
      const pasteField = settings.getByRole('textbox', {
        name: 'Settings backup JSON'
      })
      await pasteField.waitFor()
      await expect
        .poll(() => pasteField.evaluate((el) => el === document.activeElement))
        .toBe(true)
      await Promise.all([reader.waitForEvent('load'), reader.keyboard.press('Control+V')])
      await reader.waitForFunction(
        () => !document.documentElement.classList.contains('mobile-navigation-pending')
      )

      const restored = await reader.evaluate(() => {
        const root = document.documentElement
        return {
          appearance: localStorage.getItem('wotaku-theme-appearance'),
          accentColor: localStorage.getItem('preference-accent-color'),
          accentBg: localStorage.getItem('preference-accent-bg'),
          accentStrength: localStorage.getItem('preference-accent-bg-strength'),
          favicons: localStorage.getItem('preference-favicons'),
          effects: localStorage.getItem('preference-effects-v2'),
          bookmarksEnabled: localStorage.getItem('preference-bookmarks'),
          compactBar: localStorage.getItem('preference-compact-bar'),
          compactBarFloat: localStorage.getItem('preference-compact-bar-float'),
          compactBarPinned: localStorage.getItem('preference-compact-bar-pinned'),
          compactTable: localStorage.getItem('preference-compact-table'),
          tableStriped: localStorage.getItem('preference-table-striped'),
          mobileTabs: localStorage.getItem('preference-mobile-menu-tabs'),
          mobilePinned: localStorage.getItem('preference-mobile-nav-pinned'),
          mobileFloating: localStorage.getItem('preference-mobile-nav-floating'),
          goToTop: localStorage.getItem('preference-mobile-go-to-top'),
          goToTopProgress: localStorage.getItem(
            'preference-mobile-go-to-top-progress-v2'
          ),
          searchMode: localStorage.getItem('wotaku:local-search-mode'),
          searchHighlight: localStorage.getItem('wotaku:local-search-result-highlight'),
          searchSaveHistory: localStorage.getItem('wotaku:local-search-save-history'),
          searchPreload: localStorage.getItem('wotaku:local-search-excerpt-preload'),
          searchRibbon: localStorage.getItem('wotaku:local-search-ribbon-style'),
          searchDetailedList: localStorage.getItem('wotaku:local-search-detailed-list'),
          homeCards: localStorage.getItem('wotaku-home-cards-v3'),
          homePrefs: localStorage.getItem('wotaku-home-prefs-v1'),
          bookmarks: localStorage.getItem('wotaku-bookmarks'),
          classes: {
            dark: root.classList.contains('dark'),
            effectsDisabled: root.classList.contains('effects-disabled'),
            compactBar: root.classList.contains('compact-bar'),
            compactBarFloat: root.classList.contains('compact-bar-float'),
            compactTable: root.classList.contains('compact-table'),
            tableStriped: root.classList.contains('table-striped'),
            accentBg: root.hasAttribute('data-accent-bg')
          },
          intensity: root.style.getPropertyValue('--wotaku-accent-bg-intensity')
        }
      })

      expect(restored).toEqual({
        appearance: 'dark',
        accentColor: 'asuka',
        accentBg: 'true',
        accentStrength: '73',
        favicons: 'on',
        effects: 'off',
        bookmarksEnabled: 'on',
        compactBar: 'on',
        compactBarFloat: 'on',
        compactBarPinned: 'on',
        compactTable: 'off',
        tableStriped: 'on',
        mobileTabs: 'true',
        mobilePinned: 'true',
        mobileFloating: 'false',
        goToTop: 'on',
        goToTopProgress: '67',
        searchMode: '"fuzzy"',
        searchHighlight: '"solid"',
        searchSaveHistory: 'true',
        searchPreload: '"all"',
        searchRibbon: '"tabs"',
        searchDetailedList: 'false',
        homeCards: '{"homepage":["tools","websites"]}',
        homePrefs: '{"columnMode":"max","viewMode":"mini"}',
        bookmarks: '[{"title":"Tools","path":"/tools","anchor":"tools"}]',
        classes: {
          dark: true,
          effectsDisabled: true,
          compactBar: true,
          compactBarFloat: true,
          compactTable: false,
          tableStriped: true,
          accentBg: true
        },
        intensity: '0.73'
      })

      settings = await openSettings()
      await settings.getByRole('tab', { name: 'Others', exact: true }).click()
      await settings.getByRole('button', { name: 'Export', exact: true }).click()
      await expect
        .poll(() => reader.locator('.copy-toast').allTextContents())
        .toContain('Settings copied to clipboard')
      const exported = await reader.evaluate(() => navigator.clipboard.readText())
      const exportedBackup = JSON.parse(exported)
      expect(exportedBackup).toEqual({
        format: 'wotaku-settings',
        version: 1,
        settings: {
          appearance: 'dark',
          accentColor: 'asuka',
          accentBackground: true,
          accentBackgroundStrength: 73,
          favicons: true,
          effects: false,
          compactBar: true,
          compactBarFloat: true,
          compactBarPinned: true,
          compactTable: false,
          tableStriped: true,
          mobileNavPinned: true,
          mobileNavFloating: false,
          goToTopProgress: 67,
          searchMode: 'fuzzy',
          searchHighlight: 'solid',
          searchSaveHistory: true,
          searchPreload: 'all',
          searchRibbon: 'tabs',
          searchDetailedList: false,
          homeCards: ['tools', 'websites'],
          homeCardColumns: 'max',
          homeCardView: 'mini'
        },
        bookmarks: backup.bookmarks
      })
      expect(exportedBackup.settings).not.toHaveProperty('bookmarksEnabled')
      expect(exportedBackup.settings).not.toHaveProperty('mobileNavTabs')
      expect(exportedBackup.settings).not.toHaveProperty('goToTopEnabled')
      expect(exportedBackup.settings).not.toHaveProperty('searchHistory')

      await reader.evaluate(() => navigator.clipboard.writeText('not a backup'))
      await settings.getByRole('button', { name: 'Import', exact: true }).click()
      await pasteField.waitFor()
      await expect
        .poll(() => pasteField.evaluate((el) => el === document.activeElement))
        .toBe(true)
      await reader.keyboard.press('Control+V')
      await expect(settings.getByRole('alert').textContent()).resolves.toBe(
        "Clipboard doesn't contain valid JSON."
      )
      expect(
        await reader.evaluate(() => localStorage.getItem('wotaku-theme-appearance'))
      ).toBe('dark')

      await settings.getByRole('button', { name: 'Cancel', exact: true }).click()
      await settings.getByRole('button', { name: 'Export', exact: true }).waitFor()
      await expect(settings.getByRole('alert').count()).resolves.toBe(0)
      expect(errors).toEqual([])
    } finally {
      await context.close()
    }
  }
}, 90000)
