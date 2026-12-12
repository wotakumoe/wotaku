<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script lang="ts">
export interface MirrorRow {
  key: string
  pre: string
  tld: string
  post: string
  domain: string
  isOnion: boolean
}
</script>

<script setup lang="ts">
withDefaults(
  defineProps<{
    note: string
    noteHtml: string
    noteClass: string
    rows: MirrorRow[]
    faviconsEnabled: boolean
    faviconMap: Record<string, string | null>
    sheet?: boolean
  }>(),
  {
    sheet: false
  }
)

const emit = defineEmits<{
  'favicon-error': [key: string]
  select: []
}>()
</script>

<template>
  <div class="mirror-content" :class="{ 'mirror-content--sheet': sheet }">
    <p v-if="note" class="mirror-note" :class="noteClass" v-html="noteHtml" />
    <div class="mirror-scroll">
      <ul v-if="rows.length" class="mirror-list">
        <li v-for="row in rows" :key="row.key" class="mirror-item">
          <a
            :href="row.key"
            target="_blank"
            rel="noopener noreferrer"
            class="mirror-link"
            :title="row.key"
            @click="emit('select')"
          >
            <img
              v-if="faviconsEnabled && !row.isOnion && faviconMap[row.key]"
              :src="faviconMap[row.key] ?? undefined"
              class="mirror-favicon"
              alt=""
              width="14"
              height="14"
              loading="lazy"
              decoding="async"
              @error="emit('favicon-error', row.key)"
            />
            <span
              v-else-if="row.isOnion"
              class="i-simple-icons-torbrowser mirror-link-icon"
              aria-hidden="true"
            />
            <span v-else class="i-lucide-globe mirror-link-icon" aria-hidden="true" />
            <span class="mirror-link-text"
              >{{ row.pre }}<strong class="mirror-tld">{{ row.tld }}</strong
              >{{ row.post }}</span
            >
          </a>
        </li>
      </ul>
      <p v-else class="mirror-empty">No mirrors listed yet.</p>
    </div>
  </div>
</template>

<style scoped>
.mirror-scroll {
  max-height: 280px;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding: 4px 8px 10px;
}

.mirror-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mirror-item {
  display: flex;
  align-items: center;
  gap: 6px;
  border-radius: 8px;
  padding: 2px 4px;
  transition: background-color 0.15s;
}

.mirror-item:hover {
  background: var(--wotaku-c-default-soft);
}

.mirror-link {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  font-size: 13px;
  color: var(--wotaku-c-text-2);
  text-decoration: none;
  transition: color 0.15s;
}

.mirror-link:hover {
  color: var(--wotaku-c-brand-1);
}

.mirror-link-icon {
  flex: none;
  font-size: 12px;
  color: var(--wotaku-c-text-3);
}

.mirror-favicon {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 3px;
}

.mirror-link-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.mirror-tld {
  font-weight: 700;
  color: var(--wotaku-c-text-1);
}

.mirror-empty {
  margin: 0;
  padding: 8px 6px;
  font-size: 13px;
  color: var(--wotaku-c-text-3);
}

.mirror-note {
  margin: 2px 8px 6px;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.5;
  border: 1px solid;
  border-radius: 8px;
}

.mirror-note--info {
  color: var(--wotaku-custom-block-info-text);
  background-color: var(--wotaku-custom-block-info-bg);
  border-color: var(--wotaku-custom-block-info-border);
}

.mirror-note--tip {
  color: var(--wotaku-custom-block-tip-text);
  background-color: var(--wotaku-custom-block-tip-bg);
  border-color: var(--wotaku-custom-block-tip-border);
}

.mirror-note--warning {
  color: var(--wotaku-custom-block-warning-text);
  background-color: var(--wotaku-custom-block-warning-bg);
  border-color: var(--wotaku-custom-block-warning-border);
}

.mirror-note--danger {
  color: var(--wotaku-custom-block-danger-text);
  background-color: var(--wotaku-custom-block-danger-bg);
  border-color: var(--wotaku-custom-block-danger-border);
}

.mirror-note :deep(a) {
  color: inherit;
  font-weight: 600;
  text-decoration: underline dashed;
  text-underline-offset: 3px;
  text-decoration-thickness: 1px;
}

/* Phones: the shared drawer body scrolls, so let the list flow normally. */
.mirror-content--sheet .mirror-scroll {
  max-height: none;
  overflow: visible;
  padding: 0 20px 20px;
}

.mirror-content--sheet .mirror-list {
  gap: 4px;
}

.mirror-content--sheet .mirror-item {
  padding: 0;
}

.mirror-content--sheet .mirror-link {
  padding: 12px 10px;
  font-size: 14px;
  border-radius: 10px;
}

/* Normalize the fallback icon to the favicon width so list text keeps the
   same inset whether or not favicons are enabled. */
.mirror-content--sheet .mirror-link-icon {
  width: 14px;
  height: 14px;
  min-width: 0;
}
</style>
