/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export type DataTableAlign = 'left' | 'center' | 'right'

export interface DataTableCell {
  slot: string
  colspan?: number
  rowspan?: number
  align?: DataTableAlign
  attrs?: Record<string, string>
  /** Internal rowspan bookkeeping. */
  startRow?: number
}

export interface DataTableRow {
  key?: string
  cells: DataTableCell[]
}

export interface DataTableSection {
  /** `<more>` anchor for non-first sections. */
  anchor?: string
  rows: DataTableRow[]
}

export interface DataTableModel {
  columns: DataTableAlign[]
  compact?: boolean
  head: DataTableRow[]
  sections: DataTableSection[]
}

export interface DataTableTarget {
  tabPath?: string[]
  tabLabels?: string[]
  collapsiblePath?: string[]
  collapsibleLabels?: string[]
  moreAnchor?: string
  rowTitle?: string
}

export type DataTableTargets = Record<string, DataTableTarget>
