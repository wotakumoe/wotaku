<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import type { Announcement, AnnouncementType } from '../../composables/use-announcements'
import { useAnnouncements } from '../../composables/use-announcements'

defineProps<{
  posts: Announcement[]
}>()

const emit = defineEmits<{
  open: [post: Announcement]
}>()

const { isRead } = useAnnouncements()

const TYPE_META: Record<AnnouncementType, { label: string; icon: string }> = {
  section: { label: 'Section', icon: 'i-lucide:panel-top' },
  component: { label: 'Component', icon: 'i-lucide:box' },
  improvement: { label: 'Improvement', icon: 'i-lucide:sparkles' }
}
</script>

<template>
  <div v-if="posts.length === 0" class="ann-empty">
    <span class="ann-empty-kaomoji">(´・ω・`)</span>
    <p class="ann-empty-hint">No announcements to show.</p>
  </div>
  <ul v-else class="ann-list">
    <li v-for="post in posts" :key="post.id" class="ann-item">
      <button
        type="button"
        class="ann-item-btn"
        :class="{ 'is-unread': !isRead(post.id) }"
        :aria-label="`${TYPE_META[post.type].label}: ${post.title}`"
        @click="emit('open', post)"
      >
        <span class="ann-item-typeicon" :class="TYPE_META[post.type].icon" />
        <span class="ann-item-title">{{ post.title }}</span>
        <ChevronRight :size="15" :stroke-width="2" class="ann-item-chevron" />
      </button>
    </li>
  </ul>
</template>

<style scoped>
.ann-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 340px;
  gap: 10px;
  text-align: center;
}

.ann-empty-kaomoji {
  font-size: 26px;
  color: var(--wotaku-c-text-3);
  line-height: 1;
  user-select: none;
}

.ann-empty-hint {
  font-size: 13px;
  color: var(--wotaku-c-text-2);
  margin: 0;
}

.ann-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ann-item-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 8px;
  border: none;
  background: transparent;
  border-radius: 8px;
  cursor: pointer;
  text-align: left;
  transition: background 0.15s;
}

.ann-item-btn:hover {
  background: var(--wotaku-c-default-soft);
}

.ann-item-typeicon {
  flex-shrink: 0;
  font-size: 18px;
  color: var(--wotaku-c-text-2);
}

.ann-item-title {
  flex: 1;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--wotaku-c-text-1);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  min-width: 0;
}

.ann-item-btn:not(.is-unread) .ann-item-title {
  font-weight: 400;
}

.ann-item-chevron {
  flex-shrink: 0;
  color: var(--wotaku-c-text-3);
}
</style>
