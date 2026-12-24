/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { shallowRef } from 'vue'

/** Back-to-top threshold draft; null when idle. */
export const goToTopProgressPreview = shallowRef<number | null>(null)

export const normalizeGoToTopProgress = (value: unknown) => {
  const parsed = Number.parseInt(String(value))
  if (!Number.isFinite(parsed)) return 40
  return Math.min(100, Math.max(1, Math.round(parsed)))
}
