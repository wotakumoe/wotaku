<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type * as DefaultTheme from '@/shared/types/default-theme'

defineProps<{
  headers: DefaultTheme.OutlineItem[]
  root?: boolean
}>()

function onClick({ currentTarget: el }: Event) {
  const id = (el as HTMLAnchorElement).href!.split('#')[1]
  const heading = document.getElementById(decodeURIComponent(id))
  heading?.setAttribute('tabindex', '-1')
  heading?.focus({ preventScroll: true })
}
</script>

<template>
  <ul class="WotakuDocOutlineItem" :class="root ? 'root' : 'nested'">
    <li v-for="{ children, link, title } in headers">
      <a class="outline-link" :href="link" @click="onClick" :title>
        {{ title }}
      </a>
      <template v-if="children?.length">
        <WotakuDocOutlineItem :headers="children" />
      </template>
    </li>
  </ul>
</template>

<style scoped>
.root {
  position: relative;
  z-index: 1;
}

.root > li {
  position: relative;
}

.root > li > .outline-link {
  padding-inline-end: 44px;
}

:deep(.toc-bookmark-btn) {
  position: absolute;
  inset-block-start: 0;
  inset-inline-end: 0;
  color: var(--wotaku-c-text-2);
}

:deep(.toc-bookmark-btn[aria-pressed='true']) {
  color: var(--wotaku-c-link);
}

/* Match the desktop aside: filled bookmark glyph once saved. */
:deep(.toc-bookmark-btn[aria-pressed='true'] svg path) {
  fill: currentColor;
}

:deep(.toc-bookmark-btn:focus-visible),
.outline-link:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: -2px;
}

.nested {
  padding-right: 16px;
  padding-left: 16px;
}

.outline-link {
  display: block;
  line-height: 32px;
  font-size: 14px;
  font-weight: 400;
  color: var(--wotaku-c-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.5s;
}

.outline-link:hover,
.outline-link.active {
  color: var(--wotaku-c-text-1);
  transition: color 0.25s;
}

.outline-link.nested {
  padding-left: 13px;
}
</style>
