/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { getIconsCSS } from '@iconify/utils'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createBuilder, type Manifest } from 'vite'
import { excludedFiles, hostname } from '../../shared/constants.ts'
import { pagesRoot } from '../paths.ts'
import type { HeadConfig, PageData } from '../../shared/types/shared.ts'

const root = resolve(import.meta.dirname, '../../..')
const dist = resolve(root, process.env.WOTAKU_OUT_DIR || 'dist')
process.env.NODE_ENV = 'production'
const started = performance.now()
const builder = await createBuilder({
  root,
  configFile: join(root, 'vite.config.ts'),
  configLoader: 'bundle',
  environments: { client: { build: { outDir: dist } } }
})
await builder.buildApp()
const { render } = (await import(
  pathToFileURL(join(root, 'node_modules/.ssr/server.js')).href
)) as typeof import('./server.ts')
const template = readFileSync(join(dist, 'index.html'), 'utf8')
const hashmap = readFileSync(join(dist, 'hashmap.json'), 'utf8')
const manifest: Manifest = JSON.parse(
  readFileSync(join(dist, '.vite/manifest.json'), 'utf8')
)
const ssrManifest: Record<string, string[]> = JSON.parse(
  readFileSync(join(dist, '.vite/ssr-manifest.json'), 'utf8')
)
const clientChunks = new Set(
  Object.values(manifest)
    .filter(
      (entry) =>
        !entry.isWorker && entry.file.endsWith('.js') && entry !== manifest['index.html']
    )
    .map((entry) => '/' + entry.file)
)
const hydrationImports = (context: Awaited<ReturnType<typeof render>>['context']) =>
  [
    ...new Set([...(context.modules || [])].flatMap((id) => ssrManifest[id] || []))
  ].filter((file) => clientChunks.has(file))
const pages = Object.entries(manifest).filter(([file]) => file.endsWith('.md'))
const escape = (value: string | number | boolean | null | undefined) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const renderHead = (tags: HeadConfig[]) =>
  tags
    .map(([tag, attrs = {}, children = '']) => {
      const attributes = Object.entries(attrs)
        .filter(([, value]) => value != null)
        .map(([key, value]) => ` ${key}="${escape(value)}"`)
        .join('')
      return `<${tag}${attributes}>${children}${
        tag === 'meta' || tag === 'link' ? '' : `</${tag}>`
      }`
    })
    .join('')
const font = Object.values(manifest).find(
  (entry) =>
    entry.file.includes('inter-roman-latin-') &&
    entry.file.endsWith('.woff2') &&
    !entry.file.includes('latin-ext')
)
const preload = (file: string | undefined, imports: string[] = []) => {
  const files = new Set<string>()
  const visit = (key: string | undefined) => {
    const entry = key === undefined ? undefined : manifest[key]

    if (!entry || files.has(entry.file)) return

    files.add(entry.file)

    for (const dependency of entry.imports || []) visit(dependency)
  }
  visit('index.html')
  visit(file)
  return renderHead([
    [
      'link',
      {
        rel: 'preload stylesheet',
        href: '/wotaku-icons.css',
        as: 'style'
      }
    ],
    ...(font
      ? [
          [
            'link',
            {
              rel: 'preload',
              href: '/' + font.file,
              as: 'font',
              type: 'font/woff2',
              crossorigin: ''
            }
          ] as HeadConfig
        ]
      : []),
    ...[...files].map((file): HeadConfig => [
      'link',
      { rel: 'modulepreload', href: '/' + file }
    ]),
    ...imports.map((href): HeadConfig => ['link', { rel: 'modulepreload', href }])
  ])
}
const renderedPages: {
  url: string
  lastmod?: number
  frontmatter: PageData['frontmatter']
  file: string
}[] = []
const usedIcons = new Set<string>()

const pagesPrefix = relative(root, pagesRoot).replaceAll('\\', '/') + '/'

for (const [file] of pages) {
  const relative = file.startsWith(pagesPrefix) ? file.slice(pagesPrefix.length) : file
  const route = '/' + relative.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
  const { html, pageData, title, description, head: tags, context } = await render(route)
  const imports = hydrationImports(context)

  for (const icon of context.wotakuSocialIcons) usedIcons.add(icon)

  renderedPages.push({
    url: route,
    lastmod: pageData.lastUpdated,
    frontmatter: pageData.frontmatter,
    file: relative
  })
  const head = `<title>${escape(
    title
  )}</title><meta name="description" content="${escape(description)}"/>${renderHead(
    tags
  )}<script>window.__WOTAKU_SSG__=true;window.__WOTAKU_HASH_MAP__=${hashmap};window.__WOTAKU_SSR_IMPORTS__=${JSON.stringify(
    imports
  )}</script>`
  const document = template
    .replace('<!--wotaku-app-->', html)
    .replace('<body>', `<body>${context.teleports.body || ''}`)
    .replace('<!--wotaku-head-->', preload(file, imports) + head)
  const output = join(dist, relative.replace(/\.md$/, '.html'))
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, document)
}

async function renderSpecialPage(route: string) {
  const { html, title, description, head, context } = await render(route)
  const imports = hydrationImports(context)

  for (const icon of context.wotakuSocialIcons) usedIcons.add(icon)

  return template
    .replace('<!--wotaku-app-->', html)
    .replace('<body>', `<body>${context.teleports.body || ''}`)
    .replace(
      '<!--wotaku-head-->',
      `${preload(undefined, imports)}<title>${escape(
        title
      )}</title><meta name="description" content="${escape(description)}"/>${renderHead(
        head
      )}<script>window.__WOTAKU_SSG__=true;window.__WOTAKU_HASH_MAP__=${hashmap};window.__WOTAKU_SSR_IMPORTS__=${JSON.stringify(
        imports
      )}</script>`
    )
}

writeFileSync(join(dist, '404.html'), await renderSpecialPage('/404'))
const offlineDocument = (await renderSpecialPage('/offline.html')).replace(
  '</head>',
  '<script>window.__WOTAKU_OFFLINE__=true</script></head>'
)
writeFileSync(join(dist, 'offline.html'), offlineDocument)
const icons = createRequire(import.meta.url)('@iconify-json/simple-icons/icons.json')
writeFileSync(
  join(dist, 'wotaku-icons.css'),
  getIconsCSS(icons, [...usedIcons].sort(), {
    iconSelector: '.wotaku-icon-social-{name}',
    commonSelector: '.wotaku-icon-social',
    varName: 'icon',
    format: process.env.DEBUG ? 'expanded' : 'compressed',
    mode: 'mask'
  }).replace(/[^]*?}\n*/, '')
)
const manifestByFile = new Map(
  Object.values(manifest).map((entry) => ['/' + entry.file, entry])
)
function collectOfflineAssets(document: string) {
  const assets = new Set<string>()
  const addUrl = (value: string, base = 'http://offline/') => {
    const raw = value.trim()
    if (!raw || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(raw)) return

    let pathname: string
    try {
      pathname = new URL(raw, base).pathname
    } catch {
      return
    }

    if (pathname === '/offline.html' || assets.has(pathname)) return

    const file = join(dist, decodeURIComponent(pathname))
    if (!existsSync(file) || !statSync(file).isFile()) return

    assets.add(pathname)
    const entry = manifestByFile.get(pathname)

    if (entry) {
      for (const css of entry.css || []) addUrl('/' + css)
      for (const imported of entry.imports || []) {
        const importedEntry = manifest[imported]
        if (importedEntry) addUrl('/' + importedEntry.file)
      }
    }

    if (pathname.endsWith('.css')) {
      for (const match of readFileSync(file, 'utf8').matchAll(
        /url\(\s*(['"]?)(.*?)\1\s*\)/g
      )) {
        addUrl(match[2], `http://offline${pathname}`)
      }
    }
  }

  for (const tag of document.matchAll(/<(?:script|link|img|source)\b[^>]*>/gi)) {
    for (const attr of tag[0].matchAll(/\b(?:src|href)="([^"]+)"/g)) {
      addUrl(attr[1])
    }
  }

  return [...assets].sort()
}
const offlineAssets = collectOfflineAssets(offlineDocument)
writeFileSync(
  join(dist, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">' +
    renderedPages
      .map(
        (page) =>
          `<url><loc>${hostname}${escape(page.url)}</loc>${
            page.lastmod
              ? `<lastmod>${new Date(page.lastmod).toISOString()}</lastmod>`
              : ''
          }</url>`
      )
      .join('') +
    '</urlset>'
)

if (process.env.CI) {
  const { generateImages } = await import(
    pathToFileURL(join(root, 'node_modules/.ssr/opengraph.js')).href
  )
  await generateImages(
    {
      srcDir: pagesRoot,
      outDir: dist
    },
    renderedPages.filter((page) => !excludedFiles.includes(page.file))
  )
}

const headersFile = join(dist, '_headers')
writeFileSync(
  headersFile,
  readFileSync(headersFile, 'utf8') +
    '\n/assets/*\n    Cache-Control: public, max-age=31536000, immutable\n/hashmap.json\n    Cache-Control: public, max-age=0, must-revalidate\n/wotaku-icons.css\n    Cache-Control: public, max-age=0, must-revalidate\n'
)

// Hash the completed release, not just Git HEAD: edits to wiki content and
// dirty/local builds must invalidate the worker too. No app files are precached.
const release = createHash('sha256')
for (const file of readdirSync(dist, { recursive: true, encoding: 'utf8' }).sort()) {
  if (/\.(?:html|js|css|json|webmanifest)$/.test(file)) {
    release.update(file).update(readFileSync(join(dist, file)))
  }
}
// Same commit metadata the homepage footer uses for its "Updated ... ago" line.
function commitInfo() {
  try {
    const timestamp = Number(
      execFileSync('git', ['log', '-1', '--format=%ct', 'HEAD'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim()
    )
    const commit =
      process.env.GITHUB_SHA ||
      execFileSync('git', ['rev-parse', 'HEAD'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim()

    if (Number.isFinite(timestamp) && timestamp > 0 && commit) {
      return { timestamp, commit }
    }
  } catch {}
  return { timestamp: Math.floor(Date.now() / 1000), commit: 'standalone' }
}

// Stamp sw.js and every prerendered document with the release build.
const build = release.digest('hex')
const { timestamp: buildTs, commit } = commitInfo()
for (const file of readdirSync(dist, { recursive: true, encoding: 'utf8' })) {
  if (file === 'sw.js' || file.endsWith('.html')) {
    const path = join(dist, file)
    writeFileSync(
      path,
      readFileSync(path, 'utf8')
        .replaceAll('__WOTAKU_BUILD__', build)
        .replaceAll('__WOTAKU_BUILD_TS__', String(buildTs))
        .replaceAll('__WOTAKU_COMMIT__', commit)
        .replaceAll('__WOTAKU_OFFLINE_ASSETS__', JSON.stringify(offlineAssets))
    )
  }
}
console.log(
  `[wotaku] prerendered ${pages.length} pages in ${(
    (performance.now() - started) /
    1000
  ).toFixed(2)}s; peak RSS ${(process.resourceUsage().maxRSS / 1024).toFixed(1)} MiB`
)
