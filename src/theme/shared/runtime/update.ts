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

// Same formatting as the homepage footer's build age.
export const updateAge = computed(() => {
  const updatedAt = pendingUpdate.value?.updatedAt
  if (!updatedAt) return null

  const diff = Math.floor(Date.now() / 1000 - updatedAt)
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  let label: string

  if (diff < 3600) label = rtf.format(-Math.floor(diff / 60), 'minute')
  else if (diff < 86400) label = rtf.format(-Math.floor(diff / 3600), 'hour')
  else if (diff < 2592000) label = rtf.format(-Math.floor(diff / 86400), 'day')
  else label = rtf.format(-Math.floor(diff / 2592000), 'month')

  return label
})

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
