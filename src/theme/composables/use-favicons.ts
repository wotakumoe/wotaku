/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useStorage } from '@vueuse/core'
import { computed } from 'vue'

import { FaviconsStorageKey } from '../shared/constants'

export function useFavicons() {
  const favicons = useStorage(FaviconsStorageKey, 'off')
  const faviconsEnabled = computed(() => favicons.value === 'on')

  return { favicons, faviconsEnabled }
}

const FAVICON_BASE_URL = 'https://wfav.pages.dev/'
let faviconManifestPromise: Promise<Record<string, string>> | null = null
let faviconObserver: IntersectionObserver | null = null

function getFaviconManifest() {
  if (!faviconManifestPromise) {
    faviconManifestPromise = fetch(`${FAVICON_BASE_URL}manifest.json`)
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))
      )
      .then((data) => (data.icons ?? {}) as Record<string, string>)
      .catch(() => ({}) as Record<string, string>)
  }

  return faviconManifestPromise
}

export async function resolveFaviconUrl(domain: string): Promise<string | null> {
  const icons = await getFaviconManifest()
  const path = icons[domain.toLowerCase()]
  return path ? `${FAVICON_BASE_URL}${path}` : null
}

function showGlobeFallback(el: HTMLElement) {
  const span = document.createElement('span')
  span.className = 'wk-favicon wk-favicon-fallback i-hugeicons:globe-02'
  span.setAttribute('aria-hidden', 'true')
  el.replaceWith(span)
}

async function loadFavicon(img: HTMLImageElement, domain: string) {
  const icons = await getFaviconManifest()
  const path = icons[domain]

  if (!path) {
    showGlobeFallback(img)
    return
  }

  img.onerror = () => showGlobeFallback(img)
  img.src = `${FAVICON_BASE_URL}${path}`
}

function ensureFaviconObserver() {
  if (faviconObserver) return faviconObserver

  faviconObserver = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue

        const img = entry.target as HTMLImageElement
        const domain = img.dataset.domain

        if (domain) void loadFavicon(img, domain)

        observer.unobserve(img)
      }
    },
    { rootMargin: '200px' }
  )
  return faviconObserver
}

// Only plain `[text](url)` prose links
function getExternalLinkHostname(link: HTMLAnchorElement, origin: string) {
  const href = link.getAttribute('href') ?? ''

  if (!/^https?:\/\//i.test(href) || href.startsWith(origin)) return null

  if (link.querySelector('.highlight-pill, .icon-tip, img, svg')) return null

  if (!link.textContent?.trim()) return null

  try {
    return new URL(href).hostname
  } catch {
    return null
  }
}

export function applyFavicons(
  root: ParentNode,
  selector = '.wotaku-doc a[href]:not([data-favicon-applied])'
) {
  const origin = window.location.origin
  const observer = ensureFaviconObserver()

  root.querySelectorAll<HTMLAnchorElement>(selector).forEach((link) => {
    const hostname = getExternalLinkHostname(link, origin)

    if (!hostname) return

    link.dataset.faviconApplied = '1'
    const img = document.createElement('img')
    img.className = 'wk-favicon'
    img.alt = ''
    img.width = 14
    img.height = 14
    img.decoding = 'async'
    img.dataset.domain = hostname
    link.prepend(img)
    observer.observe(img)
  })
}

export function removeFavicons() {
  faviconObserver?.disconnect()
  faviconObserver = null
  document.querySelectorAll('.wk-favicon').forEach((el) => el.remove())
  document.querySelectorAll<HTMLElement>('a[data-favicon-applied]').forEach((link) => {
    delete link.dataset.faviconApplied
  })
}
