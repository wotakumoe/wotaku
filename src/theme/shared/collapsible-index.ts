/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { CollapsibleTarget } from '../../build/vite/collapsible-index-plugin'
import collapsibleIndex from 'virtual:wotaku-collapsible-index'

export function getCollapsibleTargets(pageId: string): CollapsibleTarget[] {
  return collapsibleIndex[pageId.replace(/\/+$/, '') || '/'] ?? []
}
