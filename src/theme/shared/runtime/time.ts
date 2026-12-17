/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

export function formatRelativeAge(updatedAt: number, now: number = Date.now()): string {
  const diff = Math.floor(now / 1000 - updatedAt)

  if (diff < 3600) return rtf.format(-Math.floor(diff / 60), 'minute')
  if (diff < 86400) return rtf.format(-Math.floor(diff / 3600), 'hour')
  if (diff < 2592000) return rtf.format(-Math.floor(diff / 86400), 'day')

  return rtf.format(-Math.floor(diff / 2592000), 'month')
}
