/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { computed, ref } from 'vue'

// This tab is on an older build than the active worker.
const pendingUpdate = ref<string | null>(null)
let dismissedBuild: string | null = null

export const updateAvailable = computed(() => pendingUpdate.value !== null)

export function offerUpdate(build: string) {
  // "Not now" only skips this build.
  if (build === dismissedBuild) return

  pendingUpdate.value = build
}

export function dismissUpdate() {
  dismissedBuild = pendingUpdate.value
  pendingUpdate.value = null
}

export function reloadForUpdate() {
  location.reload()
}
