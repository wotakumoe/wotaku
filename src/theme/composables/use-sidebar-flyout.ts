/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { ComputedRef, InjectionKey } from 'vue'
import { computed, inject, provide, reactive } from 'vue'

interface SidebarFlyoutState {
  active: ComputedRef<boolean>
  setOpen: (id: string, open: boolean) => void
}

const sidebarFlyoutKey: InjectionKey<SidebarFlyoutState> = Symbol('sidebar-flyout')

export function provideSidebarFlyoutState(): SidebarFlyoutState {
  const open = reactive(new Set<string>())
  const state: SidebarFlyoutState = {
    active: computed(() => open.size > 0),
    setOpen(id, value) {
      if (value) open.add(id)
      else open.delete(id)
    }
  }

  provide(sidebarFlyoutKey, state)
  return state
}

export function useSidebarFlyoutState(): SidebarFlyoutState | null {
  return inject(sidebarFlyoutKey, null)
}
