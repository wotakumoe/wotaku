// Replaced after prerendering; content-only deployments also update the worker.
const BUILD = '__WOTAKU_BUILD__'
// Unix timestamp (seconds) of the release, replaced at build time.
const BUILD_TS = __WOTAKU_BUILD_TS__
// Release commit SHA, replaced at build time.
const COMMIT = '__WOTAKU_COMMIT__'
const CACHE = `wotaku-offline-${BUILD}`
const OFFLINE = '/offline.html'

// Let tabs query which build this worker belongs to.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'wotaku:build') {
    event.ports[0]?.postMessage({ build: BUILD, updatedAt: BUILD_TS, commit: COMMIT })
  }
})

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // Only this self-contained fallback is stored. Never cache wiki HTML,
      // the chunk map, application modules, styles, search data, or APIs.
      const response = await fetch(OFFLINE, { cache: 'reload' })
      if (!response.ok) throw new Error('Offline page unavailable')
      await cache.put(OFFLINE, response)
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
  if (
    event.request.mode !== 'navigate' ||
    new URL(event.request.url).origin !== self.location.origin
  ) {
    return
  }

  // Preserve real redirects, 404s and server errors. Only a network failure
  // gets the offline page; never substitute the homepage for another route.
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' }).catch(async () => {
      const cache = await caches.open(CACHE)
      const offline = await cache.match(OFFLINE)
      return new Response(offline ? await offline.text() : 'Wotaku is offline.', {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      })
    })
  )
})
