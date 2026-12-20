<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useEffects } from '@/theme/composables/use-effects'
import { animate, motion, motionValue, useTransform, type MotionValue } from 'motion-v'
import { computed, onMounted, onUnmounted, ref, watch, type CSSProperties } from 'vue'

import type {
  SegmentInput,
  SegmentItem,
  SegmentSize,
  SegmentValue
} from './segmented-control'

interface SegmentedControlProps {
  items: SegmentInput[]
  modelValue?: SegmentValue
  defaultValue?: SegmentValue
  trackColor?: string
  thumbColor?: string
  textColor?: string
  activeTextColor?: string
  size?: SegmentSize
  radius?: number
  inset?: number
  equalSlots?: boolean
  stretch?: number
  squash?: number
  speed?: number
  glide?: number
  draggable?: boolean
  disabled?: boolean
  className?: string
  ariaLabel?: string
  ariaLabelledby?: string
}

type Slot = { l: number; r: number }
type Sample = [number, number]
type Drag = {
  id: number
  x0: number
  slot: number
  onThumb: boolean
  live: boolean
  offset: number
  w: number
  hist: Sample[]
}

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]
const SPRING_UI = { type: 'spring' as const, duration: 0.3, bounce: 0 }
const SPRING_MOMENTUM = { type: 'spring' as const, duration: 0.4, bounce: 0.2 }
const SPRING_RELAX = { type: 'spring' as const, duration: 0.16, bounce: 0 }
const DILATE = 0.19
const HANDOFF = 0.15
const FLICK = 110
const MAX_VELOCITY = 2000
const DEADZONE = 4
const SLOP = 10
const RESISTANCE = 0.55

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))
const resist = (over: number, dim: number) =>
  (over * dim * RESISTANCE) / (dim + RESISTANCE * Math.abs(over))
const project = (v: number, glide: number) => {
  const d = 1 - 0.1 * Math.pow(0.05, glide / 100)
  return ((v / 1000) * d) / (1 - d)
}
const velocityOf = (hist: Sample[], now: number) => {
  const recent = hist.filter(([t]) => now - t <= 100)
  if (recent.length < 2) return 0
  const [t0, x0] = recent[0]
  const [t1, x1] = recent[recent.length - 1]
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0
}
const nearestSlot = (slots: Slot[], x: number) => {
  let best = 0
  for (let i = 1; i < slots.length; i++) {
    const currentMid = (slots[i].l + slots[i].r) / 2
    const bestMid = (slots[best].l + slots[best].r) / 2
    if (Math.abs(currentMid - x) < Math.abs(bestMid - x)) best = i
  }
  return best
}

const props = withDefaults(defineProps<SegmentedControlProps>(), {
  modelValue: undefined,
  defaultValue: undefined,
  trackColor: undefined,
  thumbColor: undefined,
  textColor: undefined,
  activeTextColor: undefined,
  size: 'md',
  radius: 10,
  inset: 3,
  equalSlots: true,
  stretch: 100,
  squash: 3,
  speed: 1,
  glide: 75,
  draggable: true,
  disabled: false,
  className: '',
  ariaLabel: 'Segmented control',
  ariaLabelledby: undefined
})

const emit = defineEmits<{
  'update:modelValue': [value: SegmentValue]
  change: [value: SegmentValue, index: number]
}>()

const list = computed<SegmentItem[]>(() =>
  props.items.map((item) =>
    typeof item === 'string' ? { value: item, label: item } : item
  )
)
const inner = ref<SegmentValue | undefined>(props.defaultValue ?? list.value[0]?.value)
const current = computed(() =>
  props.modelValue !== undefined ? props.modelValue : inner.value
)
const index = computed(() => {
  const found = list.value.findIndex((item) => item.value === current.value)
  return found < 0 ? 0 : found
})

const { effectsEnabled } = useEffects()

const trackRef = ref<HTMLDivElement | null>(null)
const itemEls: (HTMLButtonElement | null)[] = []
let slots: Slot[] = []
let box: DOMRect | null = null
let boxScale = 1
let committed = index.value
let handoff: ReturnType<typeof setTimeout> | undefined
let drag: Drag | null = null
let gen = 0
let observer: ResizeObserver | null = null

const edgeL = motionValue(0)
const edgeR = motionValue(0)
const innerW = motionValue(0)
// The corner radius comes from a CSS variable so a radius change never leaves the clip stale.
const clipPath = useTransform(
  [edgeL, edgeR, innerW] as MotionValue<number>[],
  ([l, r, w]: number[]) =>
    // Hidden until measured; a zero width would otherwise clip to the full track.
    w > 0
      ? `inset(0 ${Math.max(0, w - r)}px 0 ${Math.max(0, l)}px round var(--seg-thumb-radius))`
      : 'inset(0 100% 0 0 round var(--seg-thumb-radius))'
)

const t = (seconds: number) => seconds / props.speed

const jumpTo = (i: number) => {
  const s = slots[i]
  if (!s) return
  clearTimeout(handoff)
  gen += 1
  edgeL.stop()
  edgeR.stop()
  edgeL.jump(s.l)
  edgeR.jump(s.r)
}

const scaleFor = (track: HTMLElement, rect: DOMRect) => {
  // getBoundingClientRect includes ancestor transforms (e.g. a popup's enter
  // scale), so normalize by the untransformed layout width.
  const width = Number.parseFloat(getComputedStyle(track).width)
  return width > 0 && rect.width > 0 ? rect.width / width : 1
}

const measure = () => {
  const track = trackRef.value
  if (!track) return
  const rect = track.getBoundingClientRect()
  const scale = scaleFor(track, rect)
  const width = rect.width / scale
  box = rect
  boxScale = scale
  slots = list.value.map((_, i) => {
    const el = itemEls[i]
    if (!el) return { l: 0, r: 0 }
    const r = el.getBoundingClientRect()
    return {
      l: (r.left - rect.left) / scale - props.inset,
      r: (r.right - rect.left) / scale - props.inset
    }
  })
  innerW.set(width - props.inset * 2)
  jumpTo(committed)
}

const listKey = computed(() =>
  list.value.map((item) => `${typeof item.value}:${String(item.value)}`).join('|')
)
onMounted(() => {
  measure()
  observer = new ResizeObserver(measure)
  if (trackRef.value) observer.observe(trackRef.value)
  if (typeof document !== 'undefined' && document.fonts) {
    void document.fonts.ready.then(measure)
  }
})
watch([listKey, () => props.size, () => props.inset, () => props.equalSlots], measure, {
  flush: 'post'
})

watch(
  index,
  (next) => {
    if (!drag && committed !== next) {
      committed = next
      jumpTo(next)
    }
  },
  { flush: 'post' }
)

watch(effectsEnabled, (enabled) => {
  if (enabled) return
  if (trackRef.value) delete trackRef.value.dataset.held
  if (drag) {
    const el = itemEls[drag.slot]
    if (el) delete el.dataset.pressed
  }
  if (!drag) jumpTo(committed)
})

onUnmounted(() => {
  observer?.disconnect()
  clearTimeout(handoff)
  edgeL.stop()
  edgeR.stop()
})

const commit = (i: number) => {
  committed = i
  const item = list.value[i]
  if (!item || i === index.value) return
  if (props.modelValue === undefined) inner.value = item.value
  emit('update:modelValue', item.value)
  emit('change', item.value, i)
}

const land = (to: number, v: number | null, flick: boolean, withSquash: boolean) => {
  const b = slots[to]
  if (!b) return
  if (!effectsEnabled.value) {
    jumpTo(to)
    return
  }
  const g = ++gen
  const dir = Math.sign((b.l + b.r) / 2 - (edgeL.get() + edgeR.get()) / 2) || 1
  const [lead, leadTo, trail, trailTo] =
    dir > 0 ? [edgeR, b.r, edgeL, b.l] : [edgeL, b.l, edgeR, b.r]
  const velocityFor = (mv: MotionValue<number>) =>
    clamp(v === null ? mv.getVelocity() : v, -MAX_VELOCITY, MAX_VELOCITY)
  animate(lead, leadTo, {
    ...(flick ? SPRING_MOMENTUM : SPRING_UI),
    duration: t(flick ? 0.4 : 0.3),
    velocity: velocityFor(lead)
  })
  const trailVelocity = velocityFor(trail)
  if (!withSquash || props.squash <= 0) {
    animate(trail, trailTo, {
      ...SPRING_UI,
      duration: t(0.3),
      velocity: trailVelocity
    })
    return
  }
  animate(trail, trailTo + dir * props.squash, {
    ...SPRING_UI,
    duration: t(0.3),
    velocity: trailVelocity
  }).then(() => {
    if (gen === g) animate(trail, trailTo, { ...SPRING_RELAX, duration: t(0.16) })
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
  const u = props.stretch / 100
  const tween = { duration: t(DILATE), ease: EASE_OUT }
  animate(edgeL, b.l + (Math.min(a.l, b.l) - b.l) * u, tween)
  animate(edgeR, b.r + (Math.max(a.r, b.r) - b.r) * u, tween)
  handoff = setTimeout(() => land(to, null, false, true), t(HANDOFF) * 1000)
}

const localX = (e: { clientX: number }) =>
  (e.clientX - (box ? box.left : 0)) / boxScale - props.inset

const handlePointerDown = (e: PointerEvent, i: number) => {
  if (props.disabled || drag || e.button !== 0) return
  const track = trackRef.value
  box = track?.getBoundingClientRect() ?? null
  boxScale = track && box ? scaleFor(track, box) : 1
  const el = e.currentTarget as HTMLElement
  try {
    el.setPointerCapture(e.pointerId)
  } catch {
    // capture unavailable
  }
  const x = localX(e)
  const onThumb = props.draggable && x >= edgeL.get() && x <= edgeR.get()
  drag = {
    id: e.pointerId,
    x0: x,
    slot: i,
    onThumb,
    live: false,
    offset: 0,
    w: 0,
    hist: [[e.timeStamp, x]]
  }
  if (onThumb) {
    clearTimeout(handoff)
    gen += 1
    edgeL.stop()
    edgeR.stop()
  } else if (effectsEnabled.value) {
    el.dataset.pressed = ''
  }
}

const handlePointerMove = (e: PointerEvent) => {
  const d = drag
  if (!d || e.pointerId !== d.id || !d.onThumb) return
  const x = localX(e)
  d.hist.push([e.timeStamp, x])
  if (d.hist.length > 8) d.hist.shift()
  if (!d.live) {
    if (Math.abs(x - d.x0) < DEADZONE) return
    d.live = true
    d.offset = x - edgeL.get()
    d.w = edgeR.get() - edgeL.get()
    if (trackRef.value) trackRef.value.dataset.held = ''
  }
  const width = innerW.get()
  const l = x - d.offset
  const maxL = width - d.w
  if (!effectsEnabled.value) {
    const c = clamp(l, 0, maxL)
    edgeL.set(c)
    edgeR.set(c + d.w)
  } else if (l < 0) {
    edgeL.set(0)
    edgeR.set(d.w - resist(-l, d.w))
  } else if (l > maxL) {
    edgeR.set(width)
    edgeL.set(maxL + resist(l - maxL, d.w))
  } else {
    edgeL.set(l)
    edgeR.set(l + d.w)
  }
}

const release = () => {
  const d = drag as Drag
  drag = null
  if (trackRef.value) delete trackRef.value.dataset.held
  const el = itemEls[d.slot]
  if (el) delete el.dataset.pressed
  return d
}

const handlePointerUp = (e: PointerEvent) => {
  const d = drag
  if (!d || e.pointerId !== d.id) return
  release()
  const x = localX(e)
  if (!d.live) {
    if (Math.abs(x - d.x0) <= SLOP && d.slot !== committed) {
      const from = committed
      commit(d.slot)
      if (effectsEnabled.value) travel(from, d.slot)
      else jumpTo(d.slot)
    }
    return
  }
  if (!effectsEnabled.value) {
    const to = nearestSlot(slots, (edgeL.get() + edgeR.get()) / 2)
    commit(to)
    jumpTo(to)
    return
  }
  const v = velocityOf(d.hist, e.timeStamp)
  const flick = Math.abs(v) > FLICK
  let to = nearestSlot(slots, (edgeL.get() + edgeR.get()) / 2 + project(v, props.glide))
  if (flick && to === committed) to = clamp(to + Math.sign(v), 0, list.value.length - 1)
  commit(to)
  land(to, v, flick, flick)
}

const handlePointerCancel = (e: PointerEvent) => {
  const d = drag
  if (!d || e.pointerId !== d.id) return
  release()
  if (!d.live) return
  if (!effectsEnabled.value) jumpTo(committed)
  else land(committed, null, false, false)
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (props.disabled) return
  const last = list.value.length - 1
  let next: number | null = null
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown')
    next = Math.min(last, index.value + 1)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
    next = Math.max(0, index.value - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = last
  if (next === null) return
  e.preventDefault()
  if (next === index.value) return
  commit(next)
  jumpTo(next)
  itemEls[next]?.focus()
}

const rootStyle = computed<CSSProperties>(() => {
  const style: Record<string, string> = {
    '--seg-radius': `${props.radius}px`,
    '--seg-inset': `${props.inset}px`,
    '--seg-thumb-radius': `${Math.max(0, props.radius - props.inset)}px`
  }
  if (props.trackColor) style['--seg-track'] = props.trackColor
  if (props.thumbColor) style['--seg-thumb'] = props.thumbColor
  if (props.textColor) style['--seg-ink'] = props.textColor
  if (props.activeTextColor) style['--seg-ink-active'] = props.activeTextColor
  return style as CSSProperties
})
</script>

<template>
  <div
    ref="trackRef"
    role="radiogroup"
    :aria-label="ariaLabelledby ? undefined : ariaLabel"
    :aria-labelledby="ariaLabelledby"
    :aria-disabled="disabled || undefined"
    :data-equal="equalSlots ? '' : undefined"
    :data-draggable="draggable && !disabled ? '' : undefined"
    :data-no-effects="!effectsEnabled ? '' : undefined"
    class="segmented-control"
    :class="[`segmented-control--${size}`, className]"
    :style="rootStyle"
    @pointermove="handlePointerMove"
    @pointerup="handlePointerUp"
    @pointercancel="handlePointerCancel"
    @lostpointercapture="handlePointerCancel"
  >
    <button
      v-for="(item, i) in list"
      :key="String(item.value)"
      :ref="(el) => (itemEls[i] = el as HTMLButtonElement | null)"
      type="button"
      role="radio"
      class="segmented-control__cell segmented-control__option"
      :aria-checked="i === index"
      :aria-label="item.ariaLabel ?? item.title"
      :title="item.title"
      :tabindex="i === index ? 0 : -1"
      :disabled="disabled"
      @pointerdown="handlePointerDown($event, i)"
      @keydown="handleKeyDown"
    >
      <span
        v-if="item.icon"
        :class="item.icon"
        class="segmented-control__icon"
        aria-hidden="true"
      />
      {{ item.label }}
    </button>
    <motion.div class="segmented-control__thumb" aria-hidden="true" :style="{ clipPath }">
      <span
        v-for="item in list"
        :key="String(item.value)"
        class="segmented-control__cell segmented-control__thumb-label"
      >
        <span
          v-if="item.icon"
          :class="item.icon"
          class="segmented-control__icon"
          aria-hidden="true"
        />
        {{ item.label }}
      </span>
    </motion.div>
  </div>
</template>

<style scoped>
.segmented-control {
  --seg-track: var(--wotaku-menu-background-color, var(--wk-c-menu-bg, #f4f4f5));
  --seg-thumb: var(--wotaku-c-bg);
  --seg-ink: var(--wotaku-c-text-1);
  --seg-ink-active: var(--wotaku-c-text-1);
  --seg-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  position: relative;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: auto;
  grid-template-rows: minmax(0, 1fr);
  align-self: center;
  box-sizing: border-box;
  width: 100%;
  height: var(--seg-h);
  padding: var(--seg-inset);
  border-radius: var(--seg-radius);
  background: var(--seg-track);
  font-family: inherit;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}

html.dark .segmented-control {
  --seg-track: var(--wotaku-menu-background-color, var(--wk-c-menu-bg, #18181b));
  --seg-thumb: var(--wotaku-c-text-1);
  --seg-ink-active: var(--wotaku-c-bg-elv);
}

.segmented-control--sm {
  --seg-h: 28px;
  --seg-font: 12px;
  --seg-pad: 10px;
  --seg-min: 36px;
}

.segmented-control--md {
  --seg-h: 36px;
  --seg-font: 13px;
  --seg-pad: 14px;
  --seg-min: 44px;
}

.segmented-control--lg {
  --seg-h: 44px;
  --seg-font: 14px;
  --seg-pad: 18px;
  --seg-min: 48px;
}

.segmented-control[data-equal] {
  grid-auto-columns: minmax(0, 1fr);
}

.segmented-control[aria-disabled] {
  opacity: 0.5;
  pointer-events: none;
}

.segmented-control__cell {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-width: var(--seg-min);
  height: 100%;
  margin: 0;
  padding: 0 var(--seg-pad);
  border: 0;
  border-radius: var(--seg-thumb-radius);
  background: transparent;
  font: inherit;
  font-size: var(--seg-font);
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  text-align: center;
  outline: none;
}

.segmented-control__option {
  position: relative;
  z-index: 0;
  color: var(--seg-ink);
  opacity: 0.72;
  cursor: pointer;
  appearance: none;
  transition:
    opacity 160ms ease,
    transform 160ms var(--seg-ease-out);
}

.segmented-control__option[aria-checked='true'] {
  opacity: 1;
  font-weight: 700;
}

.segmented-control[data-draggable] .segmented-control__option[aria-checked='true'] {
  cursor: grab;
}

.segmented-control[data-held] .segmented-control__option[aria-checked='true'] {
  cursor: grabbing;
}

.segmented-control__option[data-pressed] {
  transform: scale(0.96);
}

@media (hover: hover) and (pointer: fine) {
  .segmented-control[data-draggable]
    .segmented-control__option[aria-checked='false']:not(:disabled):hover {
    opacity: 0.9;
  }
}

.segmented-control__option:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: 2px;
}

.segmented-control__thumb {
  position: absolute;
  inset: var(--seg-inset);
  z-index: 1;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: auto;
  grid-template-rows: minmax(0, 1fr);
  background: var(--seg-thumb);
  color: var(--seg-ink-active);
  border-radius: var(--seg-thumb-radius);
  box-shadow: 0 2px 4px 0 #bababa8c;
}

html.dark .segmented-control__thumb {
  box-shadow: 0 2px 4px 0 #535353db;
}

.segmented-control .segmented-control__thumb,
.segmented-control .segmented-control__thumb * {
  pointer-events: none;
}

.segmented-control[data-equal] .segmented-control__thumb {
  grid-auto-columns: minmax(0, 1fr);
}

.segmented-control__thumb-label {
  opacity: 1;
  color: inherit;
  font-weight: 700;
  cursor: default;
}

.segmented-control[data-no-effects] .segmented-control__option {
  transition: none;
}

.segmented-control[data-no-effects] .segmented-control__option[data-pressed] {
  transform: none;
}

html.effects-disabled .segmented-control .segmented-control__option {
  transition: none;
}

html.effects-disabled .segmented-control .segmented-control__option[data-pressed] {
  transform: none;
}

@media (max-width: 767px) {
  .segmented-control {
    height: max(44px, var(--seg-h));
  }

  .segmented-control .segmented-control__cell {
    font-size: max(14px, var(--seg-font));
  }
}

@media (prefers-reduced-motion: reduce) {
  .segmented-control .segmented-control__option {
    transition: none;
  }
}
</style>
