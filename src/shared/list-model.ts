/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export interface ListItemTarget {
  tabPath?: string[]
  tabLabels?: string[]
  collapsiblePath?: string[]
  collapsibleLabels?: string[]
  listItemTitle?: string
  parentKey?: string
}

export type ListItemTargets = Record<string, ListItemTarget>
