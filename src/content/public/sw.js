// Replaced after prerendering; content-only deployments also update the worker.
const BUILD = '__WOTAKU_BUILD__'
// Unix timestamp (seconds) of the release, replaced at build time.
const BUILD_TS = __WOTAKU_BUILD_TS__
// Release commit SHA, replaced at build time.
const COMMIT = '__WOTAKU_COMMIT__'
const CACHE = `wotaku-offline-${BUILD}`
const OFFLINE = '/offline.html'
// Same-origin assets needed to hydrate the offline document; filled at build time.
const OFFLINE_ASSETS = __WOTAKU_OFFLINE_ASSETS__
const OFFLINE_ASSET_SET = new Set(OFFLINE_ASSETS)

// Let tabs query which build this worker belongs to.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'wotaku:build') {
    event.ports[0]?.postMessage({ build: BUILD, updatedAt: BUILD_TS, commit: COMMIT })
  }
})

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // Cache only the offline fallback and the assets it needs to render.
      // Never cache wiki HTML, the chunk map, search data, or APIs.
      await Promise.all(
        [OFFLINE, ...OFFLINE_ASSETS].map(async (url) => {
          const response = await fetch(url, {
            cache: url === OFFLINE ? 'reload' : 'default'
          })
          if (!response.ok) throw new Error(`Offline asset unavailable: ${url}`)
          await cache.put(url, response)
        })
      )
      await self.skipWaiting()
    })
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('wotaku-offline-') && name !== CACHE) {
          await caches.delete(name)
        }
      }
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  const url = new URL(event.request.url)

  if (url.origin !== self.location.origin) return

  if (event.request.mode === 'navigate') {
    // Preserve real redirects, 404s and server errors. Only a network failure
    // gets the offline page; never substitute the homepage for another route.
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' }).catch(async () => {
        const cache = await caches.open(CACHE)
        const offline = await cache.match(OFFLINE)
        return new Response(offline ? await offline.text() : 'Wotaku is offline.', {
          status: 503,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store'
          }
        })
      })
    )
    return
  }

  if (!OFFLINE_ASSET_SET.has(url.pathname)) return

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const cached = await cache.match(url.pathname)
      return cached || fetch(event.request)
    })()
  )
})
