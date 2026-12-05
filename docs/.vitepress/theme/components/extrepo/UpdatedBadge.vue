<script setup lang="ts">
import { computed } from 'vue'
import { formatAge, formatExactTime } from './helpers'

const props = defineProps<{
  timestamp: number
  now?: number
}>()

const age = computed(() => formatAge(props.timestamp, props.now ?? Date.now()))
const exact = computed(() => formatExactTime(props.timestamp))
const label = computed(() => `Last updated ${exact.value}`)
</script>

<template>
  <span class="ext-updated" role="img" :aria-label="label">
    <span class="i-lucide:clock-fading" />
    <span class="ext-updated-text">{{ age }}</span>
  </span>
</template>
