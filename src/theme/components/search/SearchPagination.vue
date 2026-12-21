<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
defineProps<{
  urlSearchMode: boolean
  urlTotalPages: number
  urlCurrentPage: number
  urlPageList: (number | '…')[]
  normalTotalPages: number
  normalCurrentPage: number
  normalPageList: (number | '…')[]
}>()

const emit = defineEmits<{
  goToUrlPage: [page: number]
  goToNormalPage: [page: number]
}>()
</script>

<template>
  <nav class="url-pagination" aria-label="Search result pages">
    <div
      v-if="(urlSearchMode ? urlTotalPages : normalTotalPages) > 1"
      class="url-pagination-segment"
    >
      <button
        type="button"
        class="url-page-btn url-page-nav url-page-prev"
        :disabled="(urlSearchMode ? urlCurrentPage : normalCurrentPage) <= 1"
        aria-label="Previous page"
        @click="
          urlSearchMode
            ? emit('goToUrlPage', urlCurrentPage - 1)
            : emit('goToNormalPage', normalCurrentPage - 1)
        "
      >
        <span
          class="i-hugeicons:chevron-left"
          aria-hidden="true"
          :style="{
            width: '16px',
            height: '16px',
            minWidth: '16px',
            minHeight: '16px'
          }"
        />
        <span class="url-page-label">Previous</span>
      </button>

      <template v-for="(p, pi) in urlSearchMode ? urlPageList : normalPageList" :key="pi">
        <span v-if="p === '…'" class="url-page-ellipsis">
          <span
            class="i-hugeicons:more-horizontal"
            aria-hidden="true"
            :style="{
              width: '16px',
              height: '16px',
              minWidth: '16px',
              minHeight: '16px'
            }"
          />
          <span class="visually-hidden">More pages</span>
        </span>
        <button
          v-else
          type="button"
          class="url-page-btn"
          :class="{
            active: p === (urlSearchMode ? urlCurrentPage : normalCurrentPage)
          }"
          :aria-current="
            p === (urlSearchMode ? urlCurrentPage : normalCurrentPage)
              ? 'page'
              : undefined
          "
          @click="
            urlSearchMode
              ? emit('goToUrlPage', p as number)
              : emit('goToNormalPage', p as number)
          "
        >
          {{ p }}
        </button>
      </template>

      <button
        type="button"
        class="url-page-btn url-page-nav url-page-next"
        :disabled="
          (urlSearchMode ? urlCurrentPage : normalCurrentPage) >=
          (urlSearchMode ? urlTotalPages : normalTotalPages)
        "
        aria-label="Next page"
        @click="
          urlSearchMode
            ? emit('goToUrlPage', urlCurrentPage + 1)
            : emit('goToNormalPage', normalCurrentPage + 1)
        "
      >
        <span class="url-page-label">Next</span>
        <span
          class="i-hugeicons:chevron-right"
          aria-hidden="true"
          :style="{
            width: '16px',
            height: '16px',
            minWidth: '16px',
            minHeight: '16px'
          }"
        />
      </button>
    </div>
  </nav>
</template>

<style>
.url-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto !important;
  width: 100%;
}

.url-pagination:has(.url-pagination-segment) {
  padding-top: 8px;
}

.url-pagination-segment {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
}

.url-page-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--wotaku-c-text-2);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 0.15s,
    color 0.15s,
    border-color 0.15s;
}

.url-page-btn:hover:not(:disabled):not(.active) {
  background: var(--wotaku-c-default-soft);
  color: var(--wotaku-c-text-1);
}

.url-page-btn:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
}

.url-page-btn.active {
  border-color: var(--wotaku-c-divider);
  background: var(--wotaku-c-bg);
  color: var(--wotaku-c-text-1);
  cursor: default;
}

.url-page-btn:disabled {
  opacity: 0.5;
  pointer-events: none;
}

.url-page-nav {
  gap: 4px;
}

.url-page-prev {
  padding: 0 16px 0 10px;
}

.url-page-next {
  padding: 0 10px 0 16px;
}

.url-page-ellipsis {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  color: var(--wotaku-c-text-2);
}

@media (max-width: 560px) {
  .url-pagination-segment {
    gap: 2px;
  }

  .url-page-label {
    display: none;
  }

  .url-page-btn,
  .url-page-ellipsis {
    width: 32px;
    min-width: 32px;
    height: 32px;
  }

  .url-page-prev,
  .url-page-next {
    padding: 0;
  }
}

@media (max-width: 380px) {
  .url-pagination-segment {
    gap: 1px;
  }

  .url-page-btn,
  .url-page-ellipsis {
    width: 30px;
    min-width: 30px;
    height: 30px;
  }
}
</style>
