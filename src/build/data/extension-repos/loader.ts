/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'

import { parseExtRepoAttrs } from '../../../shared/extension-repos/attrs.ts'
import {
  codebergTargets,
  fetchCodebergUpdated,
  fetchGitlabUpdated,
  fetchLastModified,
  githubTargets,
  gitlabTargets,
  LAST_UPDATED_DISABLED
} from '../../../shared/extension-repos/last-updated.ts'
import {
  assembleSchemeData,
  type ExtensionRepoData
} from '../../../shared/extension-repos/parsers.ts'
import { nonPageDirectories, pagesRoot, repositoryRoot } from '../../paths.ts'

export type { ExtensionRepoData } from '../../../shared/extension-repos/parsers.ts'

const IGNORED_DIRS = new Set(['node_modules', '.wotaku', '.git'])
const FETCH_TIMEOUT_MS = 15000
const CACHE_TTL_MS = 6 * 60 * 60 * 1000

const DOCS_DIR = pagesRoot
const CACHE_DIR = join(repositoryRoot, 'node_modules/.cache/extension-repos')
let cacheDirReady = false

function findMarkdownFiles(dir: string): string[] {
  const files: string[] = []

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name) && !nonPageDirectories.has(entry.name)) {
        files.push(...findMarkdownFiles(join(dir, entry.name)))
      }
    } else if (entry.name.endsWith('.md')) {
      files.push(join(dir, entry.name))
    }
  }

  return files
}

// Single scan of all md files, collecting urls for one scheme only.
function collectScheme(scheme: string): {
  indexUrls: string[]
  listUrls: string[]
  repoUrls: Record<string, string>
  sourceUrls: string[]
} {
  const indexUrls = new Set<string>()
  const listUrls = new Set<string>()
  const repoUrls: Record<string, string> = {}
  // Repo URLs for grouped `--` build rows. The parent row isn't backed by a
  // single index URL, so its own repo timestamp has to be fetched separately.
  const sourceUrls = new Set<string>()
  const blockRe = /:::\s*extrepo([^\n]*)\n([\s\S]*?)\n\s*:::/g
  const rowRe = /^\s*-\s*(raw|manga|anime|novel|data)\s*:\s*(https?:\/\/\S+)\s*$/i
  const repoUrlRe = /^\s*-\s*(url|src)\s*:\s*(https?:\/\/\S+)\s*$/i
  const headingRe = /^\s*==\s+.+$/
  const buildRe = /^\s*--\s+.+$/

  interface BuildEntry {
    raw?: string
    repoUrl?: string
  }

  function flushEntry(
    plainRaws: string[],
    variantUrls: string[],
    builds: BuildEntry[],
    dataUrls: string[],
    repoUrl: string | undefined
  ): void {
    const urls = [...variantUrls, ...dataUrls]

    if (dataUrls.length === 0) urls.push(...plainRaws)

    for (const url of urls) {
      indexUrls.add(url)

      if (repoUrl) repoUrls[url] = repoUrl
    }

    for (const build of builds) {
      if (!build.raw) continue

      indexUrls.add(build.raw)

      const resolved = build.repoUrl ?? repoUrl

      if (resolved) repoUrls[build.raw] = resolved
    }

    if (builds.length > 0 && repoUrl) sourceUrls.add(repoUrl)
  }

  for (const file of findMarkdownFiles(DOCS_DIR)) {
    const src = readFileSync(file, 'utf-8')
    let block: RegExpExecArray | null
    blockRe.lastIndex = 0

    while ((block = blockRe.exec(src))) {
      const headerAttrs = parseBlockAttrs(block[1])

      if ((headerAttrs.scheme || 'mihon') !== scheme) continue

      if (headerAttrs.from) listUrls.add(headerAttrs.from)

      let plainRaws: string[] = []
      let variantUrls: string[] = []
      let builds: BuildEntry[] = []
      let dataUrls: string[] = []
      let entrySrc: string | undefined
      let entryUrl: string | undefined
      let currentBuild: BuildEntry | undefined
      let inEntry = false
      let inBuild = false

      for (const line of block[2].split('\n')) {
        if (headingRe.test(line)) {
          if (inEntry) {
            flushEntry(
              plainRaws,
              variantUrls,
              builds,
              dataUrls,
              entrySrc ?? entryUrl
            )
          }

          plainRaws = []
          variantUrls = []
          builds = []
          dataUrls = []
          entrySrc = undefined
          entryUrl = undefined
          currentBuild = undefined
          inEntry = true
          inBuild = false
          continue
        }

        if (buildRe.test(line)) {
          currentBuild = {}
          builds.push(currentBuild)
          inBuild = true
          continue
        }

        const repoUrlRow = repoUrlRe.exec(line)

        if (repoUrlRow && inEntry) {
          const url = repoUrlRow[2].trim()
          const isSrc = repoUrlRow[1].toLowerCase() === 'src'

          if (inBuild && currentBuild) {
            if (isSrc || !currentBuild.repoUrl) currentBuild.repoUrl = url
          } else if (isSrc) {
            entrySrc = url
          } else {
            entryUrl = url
          }

          continue
        }

        const row = rowRe.exec(line)

        if (row && inEntry) {
          const key = row[1].toLowerCase()
          const url = row[2].trim()

          if (key === 'data') dataUrls.push(url)
          else if (key === 'raw') {
            if (inBuild && currentBuild) currentBuild.raw = url
            else plainRaws.push(url)
          } else variantUrls.push(url)
        }
      }

      if (inEntry) {
        flushEntry(
          plainRaws,
          variantUrls,
          builds,
          dataUrls,
          entrySrc ?? entryUrl
        )
      }
    }
  }

  return {
    indexUrls: [...indexUrls],
    listUrls: [...listUrls],
    repoUrls,
    sourceUrls: [...sourceUrls]
  }
}

function parseBlockAttrs(header: string): { scheme?: string; from?: string } {
  const attrs = parseExtRepoAttrs(header)
  return { scheme: attrs.scheme, from: attrs.from }
}

function cachePathFor(url: string): string {
  return join(CACHE_DIR, `${Buffer.from(url).toString('base64url')}.json`)
}

const inflight = new Map<string, Promise<unknown>>()

async function fetchOnce(url: string): Promise<unknown> {
  const cachePath = cachePathFor(url)

  if (existsSync(cachePath) && Date.now() - statSync(cachePath).mtimeMs < CACHE_TTL_MS) {
    return JSON.parse(readFileSync(cachePath, 'utf-8'))
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)

  try {
    const res = await fetch(url, { signal: ctrl.signal })

    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)

    const json = await res.json()

    if (!cacheDirReady) {
      mkdirSync(CACHE_DIR, { recursive: true })
      cacheDirReady = true
    }

    const tmp = `${cachePath}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(json))
    renameSync(tmp, cachePath)
    return json
  } finally {
    clearTimeout(timer)
  }
}

function fetchIndex(url: string): Promise<unknown> {
  const hit = inflight.get(url)

  if (hit) return hit

  const p = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await fetchOnce(url)
      } catch (err) {
        if (attempt === 1) {
          const cachePath = cachePathFor(url)

          if (existsSync(cachePath)) {
            return JSON.parse(readFileSync(cachePath, 'utf-8'))
          }

          console.warn(`[extrepo] failed to fetch ${url}: ${(err as Error).message}`)
          return []
        }
      }
    }
  })() as Promise<unknown>
  inflight.set(url, p)
  return p
}

async function fetchAtomUpdated(feedUrl: string): Promise<number | undefined> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)

  try {
    const res = await fetch(feedUrl, {
      signal: ctrl.signal,
      headers: { accept: 'application/atom+xml, application/xml, text/xml' }
    })

    if (!res.ok) return undefined

    const text = await res.text()
    const match = /<updated>([^<]+)<\/updated>/.exec(text)

    if (!match) return undefined

    const ts = Date.parse(match[1])
    return Number.isFinite(ts) ? ts : undefined
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

const LAST_UPDATED_DIR = join(CACHE_DIR, 'last-updated')

function lastUpdatedCachePath(url: string): string {
  return join(
    LAST_UPDATED_DIR,
    `${Buffer.from(url).toString('base64url')}.txt`
  )
}

function readLastUpdatedCache(
  url: string,
  repoUrl?: string
): { ts: number; fresh: boolean } | undefined {
  const path = lastUpdatedCachePath(url)

  if (!existsSync(path)) return undefined

  try {
    const raw = readFileSync(path, 'utf-8')
    let ts: number
    let cachedRepoUrl: string | undefined

    try {
      const parsed = JSON.parse(raw) as unknown

      if (parsed && typeof parsed === 'object') {
        const entry = parsed as { ts?: unknown; repoUrl?: unknown }
        ts = typeof entry.ts === 'number' ? entry.ts : Number.NaN
        cachedRepoUrl =
          typeof entry.repoUrl === 'string' ? entry.repoUrl : undefined
      } else {
        // Legacy plain-number cache entries have no source repo attached.
        ts = Number(raw)
        cachedRepoUrl = undefined
      }
    } catch {
      // Legacy plain-number cache entries have no source repo attached.
      ts = Number(raw)
      cachedRepoUrl = undefined
    }

    if (!Number.isFinite(ts)) return undefined

    // Invalidate when the resolved source repo changes (e.g. a sub-repo
    // gains or changes its `url` field).
    if (cachedRepoUrl !== repoUrl) return undefined

    return {
      ts,
      fresh: Date.now() - statSync(path).mtimeMs < CACHE_TTL_MS
    }
  } catch {
    return undefined
  }
}

function writeLastUpdatedCache(
  url: string,
  ts: number,
  repoUrl?: string
): void {
  try {
    mkdirSync(LAST_UPDATED_DIR, { recursive: true })

    const path = lastUpdatedCachePath(url)
    const tmp = `${path}.${process.pid}.tmp`

    writeFileSync(tmp, JSON.stringify({ ts, repoUrl }))
    renameSync(tmp, path)
  } catch {
    // cache is best-effort
  }
}

const lastUpdatedInflight = new Map<string, Promise<number | undefined>>()

function fetchLastUpdated(
  url: string,
  repoUrl?: string
): Promise<number | undefined> {
  const cacheKey = `${url}\n${repoUrl ?? ''}`
  const hit = lastUpdatedInflight.get(cacheKey)

  if (hit) return hit

  const p = (async () => {
    const cached = readLastUpdatedCache(url, repoUrl)

    if (cached?.fresh) return cached.ts

    let ts: number | undefined

    for (const target of githubTargets(url, repoUrl)) {
      ts = await fetchAtomUpdated(
        `https://github.com/${target.owner}/${target.repo}/commits.atom`
      )

      if (ts !== undefined) break
    }

    if (ts === undefined) {
      for (const target of gitlabTargets(url, repoUrl)) {
        ts = await fetchGitlabUpdated(target)

        if (ts !== undefined) break
      }
    }

    if (ts === undefined) {
      for (const target of codebergTargets(url, repoUrl)) {
        ts = await fetchCodebergUpdated(target)

        if (ts !== undefined) break
      }
    }

    if (ts === undefined) ts = await fetchLastModified(url)
    if (ts !== undefined) writeLastUpdatedCache(url, ts, repoUrl)
    return ts ?? cached?.ts
  })()

  lastUpdatedInflight.set(cacheKey, p)
  void p.finally(() => {
    if (lastUpdatedInflight.get(cacheKey) === p) {
      lastUpdatedInflight.delete(cacheKey)
    }
  })
  return p
}

export async function loadScheme(scheme: string): Promise<ExtensionRepoData> {
  const { indexUrls, listUrls, repoUrls, sourceUrls } = collectScheme(scheme)
  return assembleSchemeData(indexUrls, listUrls, fetchIndex, {
    sourceUrls,
    // These schemes aggregate authors/addons into rows, so a single index
    // timestamp would be misleading for every row.
    fetchLastUpdated: LAST_UPDATED_DISABLED.has(scheme)
      ? undefined
      : fetchLastUpdated,
    repoUrls
  })
}
