<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { formatAge, formatExactTime } from './helpers'
import { useTooltip } from './useTooltip'

const props = defineProps<{
  timestamp: number
  now?: number
}>()

const { show, hide } = useTooltip()

const age = computed(() => formatAge(props.timestamp, props.now ?? Date.now()))
const exact = computed(() => formatExactTime(props.timestamp))
const label = computed(() => `Last updated ${exact.value}`)

let pinned = false

function onEnter(e: MouseEvent) {
  if (!pinned) show(e, label.value)
}

function onLeave() {
  if (!pinned) hide()
}

function onClick(e: MouseEvent) {
  pinned = !pinned
  if (pinned) show(e, label.value, true)
  else hide()
}

function onDocumentPointerDown(e: PointerEvent) {
  if (!pinned) return
  if ((e.target as Element | null)?.closest('.ext-updated')) return
  pinned = false
  hide()
}

function onScroll() {
  if (!pinned) return
  pinned = false
  hide()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  window.addEventListener('scroll', onScroll, true)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  window.removeEventListener('scroll', onScroll, true)
  hide()
})
</script>

<template>
  <button
    type="button"
    class="ext-updated"
    :aria-label="label"
    @mouseenter="onEnter"
    @mouseleave="onLeave"
    @click.stop="onClick"
  >
    <span class="i-lucide:clock-fading" />
    <span class="ext-updated-text">{{ age }}</span>
  </button>
</template>
