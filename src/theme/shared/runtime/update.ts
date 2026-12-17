/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { computed, ref } from 'vue'

export interface PendingUpdate {
  build: string
  /** Unix timestamp in seconds, matching the footer's `__GIT_COMMIT_TS__`. */
  updatedAt: number | null
  /** Release commit SHA, matching the footer's `__GIT_COMMIT__`. */
  commit: string | null
}

// This tab is on an older build than the active worker.
const pendingUpdate = ref<PendingUpdate | null>(null)
let dismissedBuild: string | null = null

export const updateAvailable = computed(() => pendingUpdate.value !== null)
export const updateUpdatedAt = computed(() => pendingUpdate.value?.updatedAt ?? null)
export const updateCommit = computed(() => pendingUpdate.value?.commit ?? null)

export function offerUpdate(
  build: string,
  updatedAt: number | null = null,
  commit: string | null = null
) {
  // "Not now" only skips this build.
  if (build === dismissedBuild) return

  pendingUpdate.value = { build, updatedAt, commit }
}

export function dismissUpdate() {
  dismissedBuild = pendingUpdate.value?.build ?? null
  pendingUpdate.value = null
}

export function reloadForUpdate() {
  location.reload()
}
