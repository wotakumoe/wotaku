/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { offerUpdate, type PendingUpdate } from './update'

const BUILD_SELECTOR = 'meta[name="wotaku-build"]'
const BUILD_REQUEST = 'wotaku:build'
const BUILD_TIMEOUT_MS = 1000

function documentBuild(): string | null {
  return document.querySelector(BUILD_SELECTOR)?.getAttribute('content') ?? null
}

function workerBuild(worker: ServiceWorker): Promise<PendingUpdate | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timer = window.setTimeout(() => resolve(null), BUILD_TIMEOUT_MS)

    channel.port1.onmessage = (
      event: MessageEvent<{ build?: string; updatedAt?: number; commit?: string }>
    ) => {
      window.clearTimeout(timer)
      const build = event.data?.build
      resolve(
        build
          ? {
              build,
              updatedAt:
                typeof event.data?.updatedAt === 'number' ? event.data.updatedAt : null,
              commit: typeof event.data?.commit === 'string' ? event.data.commit : null
            }
          : null
      )
    }

    worker.postMessage({ type: BUILD_REQUEST }, [channel.port2])
  })
}

export function registerPWA() {
  if (!('serviceWorker' in navigator)) return

  const build = documentBuild()
  let controller = navigator.serviceWorker.controller

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const next = navigator.serviceWorker.controller
    // Claiming the first installation must not interrupt the initial visit.
    const wasControlled = controller !== null

    controller = next

    if (!wasControlled || !next || !build) return

    void workerBuild(next).then((worker) => {
      // Only offer updates to tabs still on an older document.
      if (!worker || worker.build === build) return

      offerUpdate(worker.build, worker.updatedAt, worker.commit)
    })
  })

  void navigator.serviceWorker
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((registration) => {
      const update = () => {
        if (navigator.onLine && document.visibilityState === 'visible') {
          void registration.update().catch(() => {})
        }
      }

      // Browsers otherwise may leave a long-running installed app on an old
      // release until its next navigation (or their daily update check).
      window.setInterval(update, 5 * 60 * 1000)
      window.addEventListener('online', update)
      document.addEventListener('visibilitychange', update)
    })
    // Installation is optional: storage restrictions or a failed update must
    // not prevent the ordinary website from loading.
    .catch(() => {})
}
