<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { computed } from 'vue'
import { getLibrarySize } from '../composables/use-library-sizes'

const props = withDefaults(defineProps<{ name: string; initialSize?: string }>(), {
  initialSize: ''
})

const size = computed(() => getLibrarySize(props.name) || props.initialSize)
</script>

<template>
  <span class="library-size">{{ size }}</span>
</template>
