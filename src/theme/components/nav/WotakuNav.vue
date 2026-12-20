<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { inBrowser } from '@/theme/shared/client'
import { computed, watchEffect } from 'vue'
import { useData } from '../../composables/base/data'
import WotakuNavBar from './WotakuNavBar.vue'

const { frontmatter } = useData()

const hasNavbar = computed(() => {
  return frontmatter.value.navbar !== false
})

watchEffect(() => {
  if (inBrowser) {
    document.documentElement.classList.toggle('hide-nav', !hasNavbar.value)
  }
})
</script>

<template>
  <header v-if="hasNavbar" class="WotakuNav">
    <WotakuNavBar>
      <template #nav-bar-title-before><slot name="nav-bar-title-before" /></template>
      <template #nav-bar-title-after><slot name="nav-bar-title-after" /></template>
      <template #nav-bar-content-before><slot name="nav-bar-content-before" /></template>
      <template #nav-bar-content-after><slot name="nav-bar-content-after" /></template>
    </WotakuNavBar>
  </header>
</template>

<style scoped>
.WotakuNav {
  position: relative;
  top: var(--wotaku-layout-top-height, 0px);
  /*rtl:ignore*/
  left: 0;
  z-index: var(--wotaku-z-index-nav);
  width: 100%;
  pointer-events: none;
  transition: background-color 0.5s;
}

@media (min-width: 768px) {
  html.compact-bar .WotakuNav {
    position: fixed;
  }
}

@media (min-width: 960px) {
  .WotakuNav {
    position: fixed;
  }
}
</style>
