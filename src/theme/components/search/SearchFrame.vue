<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { AnimatePresence } from 'motion-v'
import type { Component } from 'vue'
import MobileSheet from '../MobileSheet.vue'

withDefaults(
  defineProps<{
    open: boolean
    mobile: boolean
    title?: string
    returnFocus?: HTMLElement | null
    searchMotionDiv?: string | Component
    backdropMotion?: Record<string, unknown>
    shellMotion?: Record<string, unknown>
  }>(),
  {
    title: 'Search',
    returnFocus: null,
    searchMotionDiv: 'div',
    backdropMotion: () => ({}),
    shellMotion: () => ({})
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  'open-auto-focus': [event: Event]
  'escape-key-down': [event: KeyboardEvent]
}>()
</script>

<template>
  <MobileSheet
    v-if="mobile"
    :open="open"
    :title="title"
    :return-focus="returnFocus"
    body-class="search-sheet-body"
    flush
    @update:open="emit('update:open', $event)"
    @open-auto-focus="emit('open-auto-focus', $event)"
    @escape-key-down="emit('escape-key-down', $event)"
  >
    <template v-if="$slots['title-extra']" #title-extra>
      <slot name="title-extra" />
    </template>
    <slot />
  </MobileSheet>

  <AnimatePresence v-else>
    <component
      :is="searchMotionDiv"
      v-if="open"
      class="backdrop"
      v-bind="backdropMotion"
      @click="emit('update:open', false)"
    />
  </AnimatePresence>

  <AnimatePresence v-if="!mobile">
    <component :is="searchMotionDiv" v-if="open" class="shell" v-bind="shellMotion">
      <slot />
    </component>
  </AnimatePresence>
</template>
