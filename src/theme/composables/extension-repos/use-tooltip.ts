/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { inject, type InjectionKey, provide, ref, type App } from 'vue'

interface TooltipState {
  text: string
  x: number
  y: number
}

interface TooltipCtx {
  show: (e: MouseEvent, text: string, force?: boolean) => void
  hide: () => void
}

const KEY: InjectionKey<TooltipCtx> = Symbol('ext-tooltip')

let hoverable: boolean | undefined

function canHover(): boolean {
  if (hoverable === undefined) {
    hoverable =
      typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches
  }

  return hoverable
}

export function provideTooltip() {
  const tooltip = ref<TooltipState | null>(null)

  function show(e: MouseEvent, text: string, force = false) {
    if (!force && !canHover()) return

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    tooltip.value = { text, x: rect.left + rect.width / 2, y: rect.top }
  }

  function hide() {
    tooltip.value = null
  }

  provide(KEY, { show, hide })

  return { tooltip }
}

const staticTooltip: TooltipCtx = {
  show: () => {},
  hide: () => {}
}

/** Provides an inert tooltip context for static apps such as search excerpts. */
export function installStaticTooltip(app: App) {
  app.provide(KEY, staticTooltip)
}

export function useTooltip(): TooltipCtx {
  const ctx = inject(KEY)

  if (!ctx) {
    throw new Error(
      'useTooltip() must be called within a component tree wrapped by provideTooltip()'
    )
  }

  return ctx
}
