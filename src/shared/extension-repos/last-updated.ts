/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { fetchJsonHttp, type FetchLastUpdated } from './parsers.ts'

const FETCH_TIMEOUT_MS = 15000
const GITHUB_RESERVE = 5

export const LAST_UPDATED_DISABLED = new Set(['echo', 'stremio'])

export interface GithubTarget {
  owner: string
  repo: string
}

export function githubTargets(
  indexUrl: string,
  repoUrl?: string
): GithubTarget[] {
  const targets: GithubTarget[] = []
  const seen = new Set<string>()
  const add = (owner: string, repo: string) => {
    if (!owner || !repo) return
    const key = `${owner}/${repo}`.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    targets.push({ owner, repo })
  }

  const fromUrl = (raw: string): boolean => {
    try {
      const u = new URL(raw)
      const parts = u.pathname.split('/').filter(Boolean)
      if (
        (u.hostname === 'github.com' || u.hostname === 'www.github.com') &&
        parts.length >= 2
      ) {
        add(parts[0], parts[1])
        return true
      }
      if (u.hostname !== 'raw.githubusercontent.com' || parts.length < 2) {
        return false
      }
      add(parts[0], parts[1])
      return true
    } catch {
      return false
    }
  }

  if (fromUrl(indexUrl)) return targets
  if (repoUrl) fromUrl(repoUrl)
  if (targets.length) return targets

  try {
    const u = new URL(indexUrl)
    if (u.hostname.endsWith('.github.io')) {
      const owner = u.hostname.slice(0, -'.github.io'.length)
      const parts = u.pathname.split('/').filter(Boolean)
      if (parts.length > 1) add(owner, parts[0])
      add(owner, `${owner}.github.io`)
    }
  } catch {
  }
  return targets
}

export interface GitlabTarget {
  path: string
}

export function gitlabTargets(
  indexUrl: string,
  repoUrl?: string
): GitlabTarget[] {
  const targets: GitlabTarget[] = []
  const seen = new Set<string>()
  const add = (raw: string): boolean => {
    try {
      const u = new URL(raw)
      if (u.hostname !== 'gitlab.com') return false
      const parts = u.pathname.split('/').filter(Boolean)
      const dash = parts.indexOf('-')
      const repoParts = dash > 0 ? parts.slice(0, dash) : parts
      if (repoParts.length < 2) return false
      const path = repoParts.join('/').replace(/\.git$/, '')
      if (seen.has(path)) return true
      seen.add(path)
      targets.push({ path })
      return true
    } catch {
      return false
    }
  }
  add(indexUrl)
  if (repoUrl) add(repoUrl)
  return targets
}

export async function fetchGitlabUpdated(
  target: GitlabTarget
): Promise<number | undefined> {
  const id = encodeURIComponent(target.path)
  const json = await fetchJsonHttp(
    `https://gitlab.com/api/v4/projects/${id}/repository/commits?per_page=1`
  )
  if (!Array.isArray(json) || json.length === 0) return undefined
  const first = json[0] as Record<string, unknown>
  const raw = first.committed_date ?? first.created_at
  if (typeof raw !== 'string') return undefined
  const ts = Date.parse(raw)
  return Number.isFinite(ts) ? ts : undefined
}

export interface CodebergTarget {
  owner: string
  repo: string
}

export function codebergTargets(
  indexUrl: string,
  repoUrl?: string
): CodebergTarget[] {
  const targets: CodebergTarget[] = []
  const seen = new Set<string>()
  const add = (raw: string): boolean => {
    try {
      const u = new URL(raw)
      if (u.hostname !== 'codeberg.org') return false
      const parts = u.pathname.split('/').filter(Boolean)
      if (parts.length < 2) return false
      const owner = parts[0]
      const repo = parts[1].replace(/\.git$/, '')
      const key = `${owner}/${repo}`.toLowerCase()
      if (seen.has(key)) return true
      seen.add(key)
      targets.push({ owner, repo })
      return true
    } catch {
      return false
    }
  }
  add(indexUrl)
  if (repoUrl) add(repoUrl)
  return targets
}

export async function fetchCodebergUpdated(
  target: CodebergTarget
): Promise<number | undefined> {
  const json = await fetchJsonHttp(
    `https://codeberg.org/api/v1/repos/${target.owner}/${target.repo}/commits?limit=1`
  )
  if (!Array.isArray(json) || json.length === 0) return undefined
  const first = json[0] as Record<string, unknown>
  const commit = first.commit as Record<string, unknown> | undefined
  const committer = commit?.committer as Record<string, unknown> | undefined
  const author = commit?.author as Record<string, unknown> | undefined
  const raw = first.created ?? committer?.date ?? author?.date
  if (typeof raw !== 'string') return undefined
  const ts = Date.parse(raw)
  return Number.isFinite(ts) ? ts : undefined
}

export async function fetchLastModified(
  url: string
): Promise<number | undefined> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { method: 'HEAD', signal: ctrl.signal })
    if (!res.ok) return undefined
    const header = res.headers.get('last-modified')
    if (!header) return undefined
    const ts = Date.parse(header)
    return Number.isFinite(ts) ? ts : undefined
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

interface GithubApiResult {
  ts?: number
  limited: boolean
}

async function fetchGithubApiUpdated(
  target: GithubTarget
): Promise<GithubApiResult> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(
      `https://api.github.com/repos/${target.owner}/${target.repo}/commits?per_page=1`,
      {
        signal: ctrl.signal,
        headers: { accept: 'application/vnd.github+json' }
      }
    )
    if (res.status === 403 || res.status === 429) return { limited: true }
    if (!res.ok) return { limited: false }
    const json = await res.json() as unknown
    if (!Array.isArray(json) || json.length === 0) return { limited: false }
    const first = json[0] as Record<string, unknown>
    const commit = first.commit as Record<string, unknown> | undefined
    const committer = commit?.committer as Record<string, unknown> | undefined
    const author = commit?.author as Record<string, unknown> | undefined
    const raw = committer?.date ?? author?.date
    if (typeof raw !== 'string') return { limited: false }
    const ts = Date.parse(raw)
    return { limited: false, ts: Number.isFinite(ts) ? ts : undefined }
  } catch {
    return { limited: false }
  } finally {
    clearTimeout(timer)
  }
}

async function fetchGithubRemaining(): Promise<number | undefined> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch('https://api.github.com/rate_limit', {
      signal: ctrl.signal,
      headers: { accept: 'application/vnd.github+json' }
    })
    if (!res.ok) return undefined
    const json = await res.json() as {
      rate?: { remaining?: unknown }
    }
    const remaining = json?.rate?.remaining
    return typeof remaining === 'number' ? remaining : undefined
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}


export function createClientLastUpdated(): FetchLastUpdated {
  let budget: number | undefined
  let init: Promise<void> | undefined
  let stopped = false
  const memo = new Map<string, Promise<number | undefined>>()

  const once = (
    key: string,
    load: () => Promise<number | undefined>
  ): Promise<number | undefined> => {
    const hit = memo.get(key)
    if (hit) return hit
    const p = load()
    memo.set(key, p)
    return p
  }

  async function takeGithubBudget(): Promise<boolean> {
    if (stopped) return false
    if (!init) {
      init = fetchGithubRemaining().then((remaining) => {
        budget = remaining ?? Number.POSITIVE_INFINITY
      })
    }
    await init
    if (stopped) return false
    if (budget === undefined || budget <= GITHUB_RESERVE) {
      stopped = true
      return false
    }
    budget -= 1
    return true
  }

  return async (url, repoUrl) => {
    for (const target of githubTargets(url, repoUrl)) {
      const key = `github:${target.owner}/${target.repo}`.toLowerCase()
      const ts = await once(key, async () => {
        if (!(await takeGithubBudget())) return undefined
        const result = await fetchGithubApiUpdated(target)
        if (result.limited) {
          stopped = true
          return undefined
        }
        return result.ts
      })
      if (ts !== undefined) return ts
    }
    for (const target of gitlabTargets(url, repoUrl)) {
      const ts = await once(
        `gitlab:${target.path}`,
        () => fetchGitlabUpdated(target)
      )
      if (ts !== undefined) return ts
    }
    for (const target of codebergTargets(url, repoUrl)) {
      const key = `codeberg:${target.owner}/${target.repo}`.toLowerCase()
      const ts = await once(key, () => fetchCodebergUpdated(target))
      if (ts !== undefined) return ts
    }
    return once(`http:${url}`, () => fetchLastModified(url))
  }
}
