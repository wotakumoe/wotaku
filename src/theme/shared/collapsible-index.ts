/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { CollapsibleTarget } from '../../build/vite/collapsible-index-plugin'

let collapsibleIndexPromise: Promise<CollapsibleTarget[]> | null = null

export function loadCollapsibleIndex() {
  if (typeof window === 'undefined') return Promise.resolve([])

  if (!collapsibleIndexPromise) {
    collapsibleIndexPromise = fetch('/collapsible-index.json')
      .then((response) => {
        if (!response.ok)
          throw new Error(`Collapsible index request failed: ${response.status}`)
        return response.json()
      })
      .then((data) => (Array.isArray(data) ? (data as CollapsibleTarget[]) : []))
      .catch(() => [])
  }

  return collapsibleIndexPromise
}
