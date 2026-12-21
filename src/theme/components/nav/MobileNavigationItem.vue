<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useData } from '@/theme/shared/client'
import type * as DefaultTheme from '@/shared/types/default-theme'
import { computed } from 'vue'
import { isActive } from '../../../shared/client'
import { hasActiveLink } from '../../shared/base/sidebar'
import WotakuDocOutlineItem from '../doc/WotakuDocOutlineItem.vue'
import WotakuLink from '../link/WotakuLink.vue'

const props = withDefaults(
  defineProps<{
    item: DefaultTheme.SidebarItem
    headers: DefaultTheme.OutlineItem[]
    depth?: number
  }>(),
  { depth: 0 }
)
const { page } = useData()
const active = computed(() => isActive(page.value.relativePath, props.item.link))
const hasActive = computed(() => hasActiveLink(page.value.relativePath, props.item))
const expanded = computed(() => props.item.collapsed !== true || hasActive.value)
</script>

<template>
  <li v-if="!item.text" class="mobile-navigation-item" :class="`level-${depth}`">
    <ul v-if="item.items?.length">
      <MobileNavigationItem
        v-for="child in item.items"
        :key="child.link ?? child.text"
        :item="child"
        :headers="headers"
        :depth="depth + 1"
      />
    </ul>
  </li>
  <li v-else class="mobile-navigation-item" :class="`level-${depth}`">
    <details v-if="item.items?.length" :open="expanded">
      <summary
        class="mobile-navigation-row"
        :class="[`level-${depth}`, { active, 'has-active': hasActive }]"
      >
        <WotakuLink
          v-if="item.link"
          :href="item.link"
          :target="item.target"
          :rel="item.rel"
          :aria-current="active ? 'page' : undefined"
          ><span v-html="item.text"
        /></WotakuLink>
        <span v-else v-html="item.text" />
        <span
          class="i-hugeicons:chevron-down mobile-navigation-caret"
          aria-hidden="true"
          :style="{
            width: '18px',
            height: '18px',
            minWidth: '18px',
            minHeight: '18px'
          }"
        />
      </summary>
      <nav
        v-if="active && headers.length"
        aria-label="On this page"
        class="mobile-navigation-toc"
      >
        <WotakuDocOutlineItem :headers="headers" root />
      </nav>
      <ul>
        <MobileNavigationItem
          v-for="child in item.items"
          :key="child.link ?? child.text"
          :item="child"
          :headers="headers"
          :depth="depth + 1"
        />
      </ul>
    </details>
    <template v-else>
      <WotakuLink
        v-if="item.link"
        :href="item.link"
        :target="item.target"
        :rel="item.rel"
        class="mobile-navigation-row"
        :class="[`level-${depth}`, { active, 'has-active': hasActive }]"
        :aria-current="active ? 'page' : undefined"
        ><span v-html="item.text"
      /></WotakuLink>
      <span
        v-else
        class="mobile-navigation-row"
        :class="[`level-${depth}`, { active, 'has-active': hasActive }]"
        v-html="item.text"
      />
      <nav
        v-if="active && headers.length"
        aria-label="On this page"
        class="mobile-navigation-toc"
      >
        <WotakuDocOutlineItem :headers="headers" root />
      </nav>
    </template>
  </li>
</template>

<style scoped>
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Nested lists draw the guide once for the whole subtree, like the desktop tree. */
.mobile-navigation-item > ul,
details > ul {
  border-inline-start: 1px solid var(--wotaku-c-sidebar-guide);
  padding-inline-start: 16px;
}

.mobile-navigation-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 4px 0;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--wotaku-c-text-2);
  cursor: pointer;
  transition:
    background-color 0.2s,
    color 0.2s;
}

.mobile-navigation-row.level-0 {
  font-weight: 700;
  color: var(--wotaku-c-text-1);
}

.mobile-navigation-row.has-active {
  color: var(--wotaku-c-text-1);
}

.mobile-navigation-row.active {
  background: var(--wotaku-c-sidebar-active);
  color: var(--wotaku-c-brand-1);
}

.mobile-navigation-row.active::before {
  content: '';
  position: absolute;
  inset-block: 50%;
  inset-inline-start: 0;
  translate: 0 -50%;
  width: 2px;
  height: 20px;
  border-radius: 2px;
  background: var(--wotaku-c-brand-1);
  pointer-events: none;
}

/* Nested rows reach back to the guide so the active pill spans the indent, like desktop. */
.mobile-navigation-row:not(.level-0) {
  margin-inline-start: -17px;
  padding-inline-start: 17px;
}

@media (hover: hover) {
  .mobile-navigation-row:not(.level-0):hover {
    background: var(--wotaku-c-brand-nav-active);
  }

  a.mobile-navigation-row:not(.level-0):hover {
    background: var(--wotaku-c-sidebar-active);
  }
}

.mobile-navigation-row > :first-child {
  flex: 1;
  min-width: 0;
}

.mobile-navigation-row > span {
  min-width: 0;
}

.mobile-navigation-caret {
  flex: none;
  color: var(--wotaku-c-text-3);
  transform: rotate(-90deg);
  transition:
    transform 0.25s,
    color 0.25s;
}

.mobile-navigation-row:hover .mobile-navigation-caret {
  color: var(--wotaku-c-text-2);
}

details[open] > summary .mobile-navigation-caret {
  transform: none;
}

/* Animate folders like the desktop tree; older engines simply snap open. */
details {
  interpolate-size: allow-keywords;
}

details::details-content {
  block-size: 0;
  overflow-y: clip;
  transition:
    block-size 0.35s cubic-bezier(0.76, 0, 0.24, 1),
    content-visibility 0.35s allow-discrete;
}

details[open]::details-content {
  block-size: auto;
  transition:
    block-size 0.5s cubic-bezier(0.16, 1, 0.3, 1),
    content-visibility 0.5s allow-discrete;
}

.mobile-navigation-toc {
  margin-block: 4px;
  margin-inline: 0;
  border-inline-start: 1px solid var(--wotaku-c-divider);
  padding-inline-start: 16px;
}

.mobile-navigation-toc :deep(.outline-link) {
  min-height: 44px;
  display: flex;
  align-items: center;
  white-space: normal;
  line-height: 1.4;
  padding-block: 4px;
  color: var(--wotaku-c-text-2);
}

.mobile-navigation-toc :deep(.nested) {
  padding-inline: 12px 0;
}

.mobile-navigation-toc :deep(.toc-bookmark-btn) {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-inline-start: auto;
  width: 40px;
  height: 40px;
  border-radius: 50%;
}

.mobile-navigation-item :deep(a:focus-visible),
summary:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: -2px;
}

html.effects-disabled .mobile-navigation-row,
html.effects-disabled .mobile-navigation-caret,
html.effects-disabled details::details-content {
  transition: none !important;
}
</style>
