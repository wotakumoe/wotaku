/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export function registerPWA() {
  if (!('serviceWorker' in navigator)) return

  let controller = navigator.serviceWorker.controller
  let refreshing = false

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Claiming the first installation must not interrupt the initial visit.
    // Later releases reload the whole document, never hot-swap its chunk map.
    if (controller && !refreshing) {
      refreshing = true
      location.reload()
    }

    controller = navigator.serviceWorker.controller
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
