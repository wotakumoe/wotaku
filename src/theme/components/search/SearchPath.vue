<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

interface PathToken {
  type: 'segment' | 'separator' | 'ellipsis'
  key: string
  index?: number
  html?: string
  last?: boolean
}

interface PathIcon {
  class: string
  title?: string
  label?: string
  tooltip?: boolean
}

const props = defineProps<{
  segments: string[]
  lastIcons?: PathIcon[]
}>()

const root = ref<HTMLElement>()
const ready = ref(false)
const collapsed = ref(false)
const showEllipsis = ref(false)
const visibleIndices = ref<number[]>([])
let segmentWidths: number[] = []
let separatorWidth = 12
let ellipsisWidth = 12
let gapWidth = 4
let resizeObserver: ResizeObserver | undefined

const allIndices = computed(() => props.segments.map((_, index) => index))

const displayIndices = computed(() =>
  ready.value ? visibleIndices.value : allIndices.value
)

const tokens = computed<PathToken[]>(() => {
  const indices = displayIndices.value
  const lastIndex = props.segments.length - 1
  const out: PathToken[] = []

  for (let position = 0; position < indices.length; position++) {
    const index = indices[position]

    if (position > 0) {
      if (showEllipsis.value && index === lastIndex) {
        out.push({ type: 'separator', key: `sep-before-ellipsis-${position}` })
        out.push({ type: 'ellipsis', key: 'ellipsis' })
      }

      out.push({ type: 'separator', key: `sep-${position}` })
    }

    out.push({
      type: 'segment',
      key: `segment-${index}`,
      index,
      html: props.segments[index],
      last: index === lastIndex
    })
  }

  return out
})

function layoutWidth(indices: number[], withEllipsis: boolean) {
  const segmentsWidth = indices.reduce(
    (total, index) => total + (segmentWidths[index] ?? 0),
    0
  )
  const separatorCount = withEllipsis ? indices.length : Math.max(0, indices.length - 1)
  const ellipsis = withEllipsis ? ellipsisWidth : 0
  const childCount = indices.length + separatorCount + (withEllipsis ? 1 : 0)

  return (
    segmentsWidth +
    separatorCount * separatorWidth +
    ellipsis +
    Math.max(0, childCount - 1) * gapWidth
  )
}

function layout() {
  const rootEl = root.value
  const count = props.segments.length

  if (!rootEl || !count || !segmentWidths.length) {
    visibleIndices.value = allIndices.value
    collapsed.value = false
    showEllipsis.value = false
    return
  }

  const available = rootEl.clientWidth

  if (available <= 0) {
    visibleIndices.value = allIndices.value
    collapsed.value = false
    showEllipsis.value = false
    return
  }

  const all = allIndices.value

  if (layoutWidth(all, false) <= available + 0.5) {
    visibleIndices.value = all
    collapsed.value = false
    showEllipsis.value = false
    return
  }

  collapsed.value = true

  if (count <= 2) {
    visibleIndices.value = all
    showEllipsis.value = false
    return
  }

  for (let prefixCount = count - 2; prefixCount >= 1; prefixCount--) {
    const indices = [...all.slice(0, prefixCount), count - 1]

    if (layoutWidth(indices, true) <= available + 0.5) {
      visibleIndices.value = indices
      showEllipsis.value = true
      return
    }
  }

  visibleIndices.value = [0, count - 1]
  showEllipsis.value = true
}

async function measure() {
  ready.value = false
  collapsed.value = false
  showEllipsis.value = false
  visibleIndices.value = allIndices.value
  await nextTick()

  const rootEl = root.value

  if (!rootEl) return

  const segmentEls = [...rootEl.querySelectorAll<HTMLElement>('[data-path-segment]')]

  if (segmentEls.length !== props.segments.length) return

  const style = getComputedStyle(rootEl)
  const parsedGap = Number.parseFloat(style.columnGap || style.gap || '4')
  gapWidth = Number.isFinite(parsedGap) ? parsedGap : 4
  segmentWidths = segmentEls.map((element) => element.getBoundingClientRect().width)

  const separator = rootEl.querySelector<HTMLElement>('[data-path-separator]')
  separatorWidth = separator?.getBoundingClientRect().width || 12
  ellipsisWidth = Math.max(separatorWidth, 12)

  layout()
  ready.value = true
  await nextTick()
  observeResize()
}

function observeResize() {
  if (typeof ResizeObserver === 'undefined' || !root.value) return

  if (!resizeObserver) {
    resizeObserver = new ResizeObserver(() => {
      if (!ready.value) return

      layout()
    })
  }

  resizeObserver.disconnect()
  resizeObserver.observe(root.value)
}

const layoutKey = computed(() =>
  [
    props.segments.join('\u0000'),
    ...(props.lastIcons ?? []).map(
      (icon) =>
        `${icon.class}:${icon.title ?? ''}:${icon.label ?? ''}:${icon.tooltip ? '1' : '0'}`
    )
  ].join('\u0000')
)

watch(layoutKey, () => {
  void measure()
})

onMounted(() => {
  void measure()
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = undefined
})
</script>

<template>
  <span
    ref="root"
    class="search-path"
    :class="{
      'is-measuring': !ready,
      'is-collapsed': collapsed
    }"
  >
    <template v-for="token in tokens" :key="token.key">
      <span
        v-if="token.type === 'segment'"
        class="search-path-segment"
        :class="{ 'is-last': token.last }"
        :data-path-segment="token.index"
      >
        <template v-if="token.last && lastIcons?.length">
          <span
            v-for="(icon, iconIndex) in lastIcons"
            :key="`${icon.class}-${iconIndex}`"
            class="search-path-last-icon"
            :class="icon.class"
            :title="icon.title"
            :aria-label="icon.label"
            :aria-hidden="icon.title || icon.label ? undefined : 'true'"
            :data-tooltip-indicator="icon.tooltip ? '' : undefined"
          />
        </template>
        <span class="search-path-segment-text" v-html="token.html" />
      </span>
      <span
        v-else-if="token.type === 'separator'"
        class="i-hugeicons:arrow-right-02 search-path-separator"
        data-path-separator
        aria-hidden="true"
      />
      <span v-else class="search-path-ellipsis" aria-hidden="true">…</span>
    </template>
  </span>
</template>

<style>
.search-path {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  line-height: 1.35;
}

.search-path.is-measuring {
  visibility: hidden;
}

.search-path-segment {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.search-path-segment-text {
  display: inline-block;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.search-path.is-measuring .search-path-segment {
  flex: none;
  overflow: visible;
}

.search-path.is-measuring .search-path-segment-text {
  overflow: visible;
  text-overflow: clip;
}

.search-path-last-icon {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--wotaku-c-text-3);
  opacity: 0.75;
}

.search-path-segment.is-last {
  font-weight: 500;
}

.search-path-separator {
  flex: none;
  width: 12px;
  height: 12px;
  opacity: 0.5;
}

.search-path-ellipsis {
  flex: none;
  color: var(--wotaku-c-text-3);
  line-height: inherit;
}
</style>
