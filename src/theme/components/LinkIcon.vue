<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
withDefaults(
  defineProps<{
    enabled?: boolean
    src?: string | null
    isOnion?: boolean
  }>(),
  {
    enabled: false,
    src: null,
    isOnion: false
  }
)

const emit = defineEmits<{
  error: []
}>()
</script>

<template>
  <img
    v-if="enabled && !isOnion && src"
    :src="src"
    class="link-icon link-icon--favicon"
    alt=""
    width="14"
    height="14"
    loading="lazy"
    decoding="async"
    @error="emit('error')"
  />
  <span
    v-else-if="isOnion"
    class="i-simple-icons-torbrowser link-icon"
    aria-hidden="true"
  />
  <span v-else class="i-hugeicons:globe-02 link-icon" aria-hidden="true" />
</template>

<style scoped>
.link-icon {
  flex: none;
  width: 14px;
  height: 14px;
  min-width: 14px;
  min-height: 14px;
  font-size: 12px;
  color: var(--wotaku-c-text-3);
}

.link-icon--favicon {
  border-radius: 3px;
}
</style>
