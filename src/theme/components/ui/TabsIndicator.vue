<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useEffects } from '@/theme/composables/use-effects'
import { animate, motion, motionValue, useTransform, type MotionValue } from 'motion-v'
import { injectTabsRootContext } from 'reka-ui'
import { onUnmounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ inset?: number }>(), {
  inset: 12
})

type Slot = { l: number; r: number }

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]
const SPRING_UI = { type: 'spring' as const, duration: 0.3, bounce: 0 }
const SPRING_RELAX = { type: 'spring' as const, duration: 0.16, bounce: 0 }
const DILATE = 0.19
const HANDOFF = 0.15
const MAX_VELOCITY = 2000
const STRETCH = 100
const SQUASH = 3

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const { effectsEnabled } = useEffects()
const context = injectTabsRootContext()

const ready = ref(false)
const edgeL = motionValue(0)
const edgeR = motionValue(0)
const leftPx = useTransform(edgeL, (value) => `${value}px`)
const widthPx = useTransform(
  [edgeL, edgeR] as MotionValue<number>[],
  ([l, r]: number[]) => `${Math.max(0, r - l)}px`
)

let tabs: HTMLElement[] = []
let slots: Slot[] = []
let committed = -1
let handoff: ReturnType<typeof setTimeout> | undefined
let gen = 0
let observer: ResizeObserver | null = null

const jumpTo = (i: number) => {
  const slot = slots[i]
  if (!slot) return
  clearTimeout(handoff)
  gen += 1
  edgeL.stop()
  edgeR.stop()
  edgeL.jump(slot.l)
  edgeR.jump(slot.r)
}

const land = (to: number, withSquash: boolean) => {
  const slot = slots[to]
  if (!slot) return
  const g = ++gen
  const dir = Math.sign((slot.l + slot.r) / 2 - (edgeL.get() + edgeR.get()) / 2) || 1
  const [lead, leadTo, trail, trailTo] =
    dir > 0 ? [edgeR, slot.r, edgeL, slot.l] : [edgeL, slot.l, edgeR, slot.r]
  animate(lead, leadTo, {
    ...SPRING_UI,
    duration: 0.3,
    velocity: clamp(lead.getVelocity(), -MAX_VELOCITY, MAX_VELOCITY)
  })
  const trailVelocity = clamp(trail.getVelocity(), -MAX_VELOCITY, MAX_VELOCITY)
  if (!withSquash || SQUASH <= 0) {
    animate(trail, trailTo, {
      ...SPRING_UI,
      duration: 0.3,
      velocity: trailVelocity
    })
    return
  }
  animate(trail, trailTo + dir * SQUASH, {
    ...SPRING_UI,
    duration: 0.3,
    velocity: trailVelocity
  }).then(() => {
    if (gen === g) {
      animate(trail, trailTo, {
        ...SPRING_RELAX,
        duration: 0.16
      })
    }
  })
}

const travel = (from: number, to: number) => {
  const a = slots[from]
  const b = slots[to]
  if (!a || !b) return
  clearTimeout(handoff)
  gen += 1
  if (!effectsEnabled.value) {
    edgeL.stop()
    edgeR.stop()
    edgeL.jump(b.l)
    edgeR.jump(b.r)
    return
  }
  const u = STRETCH / 100
  const tween = { duration: DILATE, ease: EASE_OUT }
  animate(edgeL, b.l + (Math.min(a.l, b.l) - b.l) * u, tween)
  animate(edgeR, b.r + (Math.max(a.r, b.r) - b.r) * u, tween)
  handoff = setTimeout(() => land(to, true), HANDOFF * 1000)
}

const readLayout = () => {
  const list = context.tabsList?.value
  if (!list) return null
  tabs = Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]'))
  const active = tabs.findIndex((tab) => tab.dataset.state === 'active')
  if (active < 0 || !tabs[active]?.offsetWidth) return null
  const origin = list.getBoundingClientRect().left + list.clientLeft
  slots = tabs.map((tab) => {
    const rect = tab.getBoundingClientRect()
    return {
      l: rect.left - origin + props.inset,
      r: rect.right - origin - props.inset
    }
  })
  return active
}

const syncLayout = (animateChange: boolean) => {
  const active = readLayout()
  if (active === null) return
  if (!ready.value || committed !== active) {
    const previous = committed
    const changed = ready.value && previous >= 0 && previous !== active
    committed = active
    if (animateChange && changed) travel(previous, active)
    else jumpTo(active)
    ready.value = true
    return
  }
  jumpTo(active)
}

const bindTabs = (list: HTMLElement | undefined) => {
  observer?.disconnect()
  observer = null
  if (!list) return
  observer = new ResizeObserver(() => syncLayout(false))
  observer.observe(list)
  for (const tab of list.querySelectorAll<HTMLElement>('[role="tab"]')) {
    observer.observe(tab)
  }
}

watch(
  () => context.tabsList?.value,
  (list) => {
    bindTabs(list)
    syncLayout(false)
    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.ready.then(() => syncLayout(false))
    }
  },
  { immediate: true, flush: 'post' }
)

watch(
  () => context.modelValue.value,
  () => syncLayout(true),
  { flush: 'post' }
)

watch(effectsEnabled, (enabled) => {
  if (!enabled && committed >= 0) jumpTo(committed)
})

onUnmounted(() => {
  observer?.disconnect()
  clearTimeout(handoff)
  edgeL.stop()
  edgeR.stop()
})
</script>

<template>
  <motion.span
    v-if="ready"
    class="tabs-indicator"
    aria-hidden="true"
    :data-no-effects="!effectsEnabled ? '' : undefined"
    :style="{ left: leftPx, width: widthPx }"
  />
</template>

<style scoped>
.tabs-indicator {
  position: absolute;
  bottom: -1px;
  z-index: 1;
  height: 2px;
  border-radius: 9999px;
  background: var(--wotaku-c-brand-1);
  pointer-events: none;
}
</style>
