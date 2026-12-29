/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { ref } from 'vue'

/** Current linked/highlighted row from `?tb=`. */
export const selectedTableRowKey = ref<string | null>(null)

/** Requested `<more>` anchors from URL or deep link. */
export const requestedTableMoreAnchors = ref<string[]>([])

export interface TableUrlUpdateDetail {
  table: HTMLElement
  row: string | null
  replace?: boolean
}

export const TABLE_URL_UPDATE_EVENT = 'wotaku:table-url-update'
export const TABLE_EXPAND_EVENT = 'wotaku:table-expand'

export function setSelectedTableRowKey(key: string | null) {
  selectedTableRowKey.value = key
}

export function setRequestedTableMoreAnchors(anchors: string[]) {
  requestedTableMoreAnchors.value = [...anchors]
}

export function requestTableUrlUpdate(detail: TableUrlUpdateDetail) {
  window.dispatchEvent(
    new CustomEvent<TableUrlUpdateDetail>(TABLE_URL_UPDATE_EVENT, { detail })
  )
}

/** Reveal all `<more>` sections in a rendered table. */
export function expandTableSections(table: HTMLElement) {
  window.dispatchEvent(
    new CustomEvent<{ table: HTMLElement }>(TABLE_EXPAND_EVENT, {
      detail: { table }
    })
  )
}
