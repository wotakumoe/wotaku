<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed } from 'vue'
import { formatAge, formatExactTime } from '../../shared/extension-repos/helpers'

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
    <span class="i-hugeicons:clock-fading" />
    <span class="ext-updated-text">{{ age }}</span>
  </span>
</template>
