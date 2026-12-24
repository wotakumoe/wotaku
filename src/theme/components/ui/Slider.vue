<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useEffects } from '@/theme/composables/use-effects'
import { animate, motion, motionValue, useTransform, type MotionValue } from 'motion-v'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

interface SliderProps {
  modelValue: number
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  valueText?: string
  ariaLabel?: string
  ariaLabelledby?: string
}

type Sample = [number, number]

interface Drag {
  id: number
  offset: number
  samples: Sample[]
  startValue: number
  overdrag: boolean
}

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]
const SPRING_SETTLE = { type: 'spring' as const, duration: 0.32, bounce: 0.12 }
const SPRING_RUBBER = { type: 'spring' as const, duration: 0.38, bounce: 0.2 }
const SPRING_RELAX = { type: 'spring' as const, duration: 0.16, bounce: 0 }
const MAX_VELOCITY = 2000
const RESISTANCE = 0.55
const THUMB_PRESS_X = 1.12
const THUMB_PRESS_Y = 0.9

const props = withDefaults(defineProps<SliderProps>(), {
  min: 0,
  max: 100,
  step: 1,
  disabled: false,
  valueText: undefined,
  ariaLabel: 'Slider',
  ariaLabelledby: undefined
})

const emit = defineEmits<{
  'update:modelValue': [value: number]
  change: [value: number]
  cancel: []
}>()

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const resist = (over: number, dim: number) =>
  (over * dim * RESISTANCE) / (dim + RESISTANCE * Math.abs(over))

const velocityOf = (samples: Sample[], now: number) => {
  const recent = samples.filter(([t]) => now - t <= 100)
  if (recent.length < 2) return 0
  const [t0, x0] = recent[0]
  const [t1, x1] = recent[recent.length - 1]
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0
}

const normalizeValue = (value: number) => {
  const numeric = Number(value)
  const safe = Number.isFinite(numeric) ? numeric : props.min
  const clamped = clamp(safe, props.min, props.max)
  if (!(props.step > 0)) return clamped
  const snapped = props.min + Math.round((clamped - props.min) / props.step) * props.step
  return clamp(Number(snapped.toFixed(10)), props.min, props.max)
}

const { effectsEnabled } = useEffects()

const rootRef = ref<HTMLDivElement | null>(null)
const thumbRef = ref<HTMLDivElement | null>(null)
const held = ref(false)

const thumbX = motionValue(0)
const fillWidth = motionValue(0)
const stretchX = motionValue(1)
const stretchY = motionValue(1)

const thumbTransform = useTransform(
  [thumbX, stretchX, stretchY] as MotionValue<number>[],
  ([x, sx, sy]: number[]) => `translate3d(${x}px, 0, 0) scale(${sx}, ${sy})`
)
const fillWidthPx = useTransform(fillWidth, (value) => `${Math.max(0, value)}px`)

let travel = 0
let thumbWidth = 28
let inset = 3
let drag: Drag | null = null
let targetValue = normalizeValue(props.modelValue)
let observer: ResizeObserver | null = null

const normalizedModel = computed(() => normalizeValue(props.modelValue))

const progressOf = (value: number) => {
  const span = props.max - props.min
  return span > 0 ? clamp((value - props.min) / span, 0, 1) : 0
}

const valueOfProgress = (progress: number) =>
  normalizeValue(props.min + progress * (props.max - props.min))

const fillForProgress = (progress: number) =>
  thumbWidth / 2 + clamp(progress, 0, 1) * travel

const stopAnimations = () => {
  thumbX.stop()
  fillWidth.stop()
  stretchX.stop()
  stretchY.stop()
}

const jumpToTarget = () => {
  stopAnimations()
  const progress = progressOf(targetValue)
  thumbX.jump(progress * travel)
  fillWidth.jump(fillForProgress(progress))
  stretchX.jump(1)
  stretchY.jump(1)
}

const settleTo = (value: number, velocity: number, overdrag: boolean) => {
  const progress = progressOf(value)
  const nextX = progress * travel
  const nextFill = fillForProgress(progress)

  if (!effectsEnabled.value) {
    stopAnimations()
    thumbX.jump(nextX)
    fillWidth.jump(nextFill)
    stretchX.jump(1)
    stretchY.jump(1)
    return
  }

  const spring = overdrag ? SPRING_RUBBER : SPRING_SETTLE
  const v = clamp(velocity, -MAX_VELOCITY, MAX_VELOCITY)
  animate(thumbX, nextX, { ...spring, velocity: v })
  animate(fillWidth, nextFill, { ...spring, velocity: v * 0.5 })
  animate(stretchX, 1, { ...SPRING_RELAX })
  animate(stretchY, 1, { ...SPRING_RELAX })
}

const measure = () => {
  const root = rootRef.value
  if (!root) return

  const previousTravel = travel
  travel = 0
  thumbWidth = thumbRef.value?.offsetWidth || 28
  const style = getComputedStyle(root)
  inset = Number.parseFloat(style.getPropertyValue('--slider-inset')) || 3
  travel = Math.max(0, root.clientWidth - inset * 2 - thumbWidth)

  if (!drag) {
    jumpToTarget()
  } else if (previousTravel !== travel) {
    // Keep the thumb aligned after a mid-drag resize.
    jumpToTarget()
  }
}

const updateStretch = (velocity: number) => {
  if (!effectsEnabled.value) {
    stretchX.set(1)
    stretchY.set(1)
    return
  }
  const speed = clamp(Math.abs(velocity) / 2200, 0, 1)
  stretchX.set(THUMB_PRESS_X + speed * 0.16)
  stretchY.set(Math.max(0.72, THUMB_PRESS_Y - speed * 0.1))
}

const setFromProgress = (rawProgress: number) => {
  const clamped = clamp(rawProgress, 0, 1)
  let displayProgress = clamped

  if (effectsEnabled.value && rawProgress !== clamped && travel > 0) {
    const overPx = (rawProgress - clamped) * travel
    displayProgress = clamped + resist(overPx, travel) / travel
  }

  thumbX.set(displayProgress * travel)
  fillWidth.set(fillForProgress(clamped))

  if (drag) {
    drag.overdrag = rawProgress < 0 || rawProgress > 1
  }

  const nextValue = valueOfProgress(rawProgress)
  if (nextValue !== targetValue) {
    targetValue = nextValue
    emit('update:modelValue', nextValue)
  }
}

const localPointerX = (event: { clientX: number }) => {
  const root = rootRef.value
  if (!root) return 0
  const rect = root.getBoundingClientRect()
  const scale = root.offsetWidth > 0 && rect.width > 0 ? rect.width / root.offsetWidth : 1
  return (event.clientX - rect.left) / scale
}

const progressFromPointer = (event: { clientX: number }, active: Drag) => {
  const center = localPointerX(event) - active.offset
  return travel > 0 ? (center - inset - thumbWidth / 2) / travel : 0
}

const beginPress = () => {
  if (!effectsEnabled.value) return
  animate(stretchX, THUMB_PRESS_X, { duration: 0.12, ease: EASE_OUT })
  animate(stretchY, THUMB_PRESS_Y, { duration: 0.12, ease: EASE_OUT })
}

const handlePointerDown = (e: PointerEvent) => {
  if (props.disabled || drag || e.button !== 0) return
  const root = rootRef.value
  if (!root) return

  measure()
  const x = localPointerX(e)
  const thumbLeft = inset + thumbX.get()
  const onThumb = x >= thumbLeft && x <= thumbLeft + thumbWidth
  const thumbCenter = inset + thumbWidth / 2 + thumbX.get()

  try {
    root.setPointerCapture(e.pointerId)
    root.focus({ preventScroll: true })
  } catch {
    // capture/focus unavailable
  }

  stopAnimations()

  drag = {
    id: e.pointerId,
    offset: onThumb ? x - thumbCenter : 0,
    samples: [[e.timeStamp, x]],
    startValue: targetValue,
    overdrag: false
  }
  held.value = true

  beginPress()

  if (!onThumb) {
    const rawProgress = progressFromPointer(e, drag)
    setFromProgress(rawProgress)
  }
}

const handlePointerMove = (e: PointerEvent) => {
  const active = drag
  if (!active || e.pointerId !== active.id) return

  const x = localPointerX(e)
  active.samples.push([e.timeStamp, x])
  if (active.samples.length > 8) active.samples.shift()

  const rawProgress = progressFromPointer(e, active)
  updateStretch(velocityOf(active.samples, e.timeStamp))
  setFromProgress(rawProgress)
}

const releaseCapture = () => {
  const root = rootRef.value
  if (!root) return
  for (const id of [drag?.id].filter((value): value is number => value !== undefined)) {
    try {
      if (root.hasPointerCapture(id)) root.releasePointerCapture(id)
    } catch {
      // ignore
    }
  }
}

const handlePointerUp = (e: PointerEvent) => {
  const active = drag
  if (!active || e.pointerId !== active.id) return

  const rawProgress = progressFromPointer(e, active)
  updateStretch(velocityOf(active.samples, e.timeStamp))
  setFromProgress(rawProgress)

  const velocity = velocityOf(active.samples, e.timeStamp)
  drag = null
  held.value = false
  try {
    if (rootRef.value?.hasPointerCapture(e.pointerId)) {
      rootRef.value.releasePointerCapture(e.pointerId)
    }
  } catch {
    // ignore
  }

  emit('change', targetValue)
  settleTo(targetValue, velocity, active.overdrag)
}

const handlePointerCancel = (e: PointerEvent) => {
  const active = drag
  if (!active || e.pointerId !== active.id) return

  drag = null
  held.value = false
  try {
    if (rootRef.value?.hasPointerCapture(e.pointerId)) {
      rootRef.value.releasePointerCapture(e.pointerId)
    }
  } catch {
    // ignore
  }

  const restored = active.startValue
  if (targetValue !== restored) {
    targetValue = restored
    emit('update:modelValue', restored)
  }
  emit('cancel')
  settleTo(restored, 0, false)
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (props.disabled || drag) return

  const step = props.step > 0 ? props.step : 1
  const page = Math.max(step, Math.round((props.max - props.min) / 10 / step) * step)
  let next: number | null = null

  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowUp':
      next = targetValue + step
      break
    case 'ArrowLeft':
    case 'ArrowDown':
      next = targetValue - step
      break
    case 'PageUp':
      next = targetValue + page
      break
    case 'PageDown':
      next = targetValue - page
      break
    case 'Home':
      next = props.min
      break
    case 'End':
      next = props.max
      break
    default:
      return
  }

  e.preventDefault()
  const nextValue = normalizeValue(next)
  if (nextValue === targetValue) return

  targetValue = nextValue
  emit('update:modelValue', nextValue)
  emit('change', nextValue)
  settleTo(nextValue, 0, false)
}

watch(
  () => props.modelValue,
  (value) => {
    if (drag) return
    const normalized = normalizeValue(value)
    if (normalized === targetValue) return
    targetValue = normalized
    settleTo(normalized, 0, false)
  }
)

watch(
  () => [props.min, props.max, props.step] as const,
  () => {
    targetValue = normalizeValue(props.modelValue)
    measure()
  }
)

watch(effectsEnabled, (enabled) => {
  if (enabled) return
  const active = drag
  drag = null
  held.value = false
  if (active) {
    const restored = active.startValue
    if (targetValue !== restored) {
      targetValue = restored
      emit('update:modelValue', restored)
    }
    emit('cancel')
  }
  jumpToTarget()
})

onMounted(() => {
  measure()
  observer = new ResizeObserver(measure)
  if (rootRef.value) observer.observe(rootRef.value)
  if (typeof document !== 'undefined' && document.fonts) {
    void document.fonts.ready.then(measure)
  }
  // Track on window so ancestor gesture capture can't interrupt drags.
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('pointercancel', handlePointerCancel)
})

onUnmounted(() => {
  observer?.disconnect()
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', handlePointerUp)
  window.removeEventListener('pointercancel', handlePointerCancel)
  releaseCapture()
  stopAnimations()
})
</script>

<template>
  <div
    ref="rootRef"
    class="wotaku-slider"
    :data-disabled="disabled ? '' : undefined"
    :data-no-effects="!effectsEnabled ? '' : undefined"
    :data-held="held ? '' : undefined"
    role="slider"
    :tabindex="disabled ? undefined : 0"
    :aria-label="ariaLabelledby ? undefined : ariaLabel"
    :aria-labelledby="ariaLabelledby"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="normalizedModel"
    :aria-valuetext="valueText"
    :aria-disabled="disabled || undefined"
    aria-orientation="horizontal"
    @pointerdown="handlePointerDown"
    @keydown="handleKeyDown"
  >
    <motion.div
      class="wotaku-slider__fill"
      aria-hidden="true"
      :style="{ width: fillWidthPx }"
    />
    <motion.div
      ref="thumbRef"
      class="wotaku-slider__thumb"
      aria-hidden="true"
      :style="{ transform: thumbTransform }"
    />
  </div>
</template>

<style scoped>
.wotaku-slider {
  --slider-inset: 3px;
  --slider-thumb-w: 28px;
  --slider-track: var(--wk-c-menu-bg, #e8e6ec);
  --slider-thumb: var(--wotaku-c-bg, #fefbff);
  --slider-fill: color-mix(in oklch, var(--wotaku-c-brand-1) 28%, transparent);
  position: relative;
  box-sizing: border-box;
  width: 100%;
  height: 36px;
  border-radius: 10px;
  background: var(--slider-track);
  cursor: pointer;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  outline: none;
}

html.dark .wotaku-slider {
  --slider-track: var(--wk-c-menu-bg, #2c2c31);
  --slider-thumb: var(--wotaku-c-text-1, #e3e2e6);
  --slider-fill: color-mix(in oklch, var(--wotaku-c-brand-1) 34%, transparent);
}

.wotaku-slider:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: 2px;
}

.wotaku-slider[data-disabled] {
  opacity: 0.5;
  pointer-events: none;
  cursor: default;
}

.wotaku-slider[data-held] {
  cursor: grabbing;
}

.wotaku-slider__fill {
  position: absolute;
  top: var(--slider-inset);
  bottom: var(--slider-inset);
  left: var(--slider-inset);
  z-index: 0;
  border-radius: 7px;
  background: var(--slider-fill);
  pointer-events: none;
}

.wotaku-slider__thumb {
  position: absolute;
  top: var(--slider-inset);
  bottom: var(--slider-inset);
  left: var(--slider-inset);
  z-index: 1;
  width: var(--slider-thumb-w);
  border-radius: 7px;
  background: var(--slider-thumb);
  box-shadow: 0 2px 4px 0 #bababa8c;
  pointer-events: none;
  will-change: transform;
  transform-origin: center;
  transition: box-shadow 160ms ease;
}

html.dark .wotaku-slider__thumb {
  box-shadow: 0 2px 4px 0 #535353db;
}

.wotaku-slider[data-held] .wotaku-slider__thumb {
  box-shadow: 0 4px 8px 0 #bababa66;
}

html.dark .wotaku-slider[data-held] .wotaku-slider__thumb {
  box-shadow: 0 4px 8px 0 #535353cc;
}

.wotaku-slider[data-no-effects] .wotaku-slider__thumb,
html.effects-disabled .wotaku-slider__thumb {
  transition: none;
  will-change: auto;
}

@media (max-width: 767px) {
  .wotaku-slider {
    --slider-thumb-w: 32px;
    height: max(44px, 36px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .wotaku-slider__thumb {
    transition: none;
  }
}
</style>
