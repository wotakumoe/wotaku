<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import type * as DefaultTheme from '@/shared/types/default-theme'
import { computed } from 'vue'
import type { HomeCard } from '../../../shared/constants'
import { homeCards, sidebar } from '../../../shared/constants'
import type { Bookmark as BookmarkItem } from '../../composables/use-bookmarks'
import { useBookmarks } from '../../composables/use-bookmarks'

const emit = defineEmits<{ navigate: [] }>()

const { bookmarks, remove } = useBookmarks()

function flattenSidebarPaths(items: DefaultTheme.SidebarItem[]): string[] {
  const paths: string[] = []

  for (const item of items) {
    if (item.link) paths.push(item.link)

    if (item.items) paths.push(...flattenSidebarPaths(item.items))
  }

  return paths
}

const sidebarPathOrder = flattenSidebarPaths(
  Array.isArray(sidebar) ? sidebar : Object.values(sidebar).flat()
)

function sidebarIndex(path: string): number {
  const exact = sidebarPathOrder.indexOf(path)
  return exact !== -1 ? exact : Infinity
}

function cardIconToClass(icon: string): string {
  const m = icon.match(/^:(.+):$/)

  if (!m) return 'i-hugeicons:file-text'

  const name = m[1]
  const dash = name.indexOf('-')

  if (dash === -1) return 'i-hugeicons:file-text'

  return `i-${name.slice(0, dash)}:${name.slice(dash + 1)}`
}

function getPageCard(path: string): HomeCard | null {
  let best: HomeCard | null = null
  let bestLen = 0

  for (const card of homeCards) {
    if (
      (path === card.link || path.startsWith(card.link + '/')) &&
      card.link.length > bestLen
    ) {
      best = card
      bestLen = card.link.length
    }
  }

  return best
}

type PageGroup = { path: string; card: HomeCard | null; items: BookmarkItem[] }
type TopLevelEntry = {
  type: 'page'
  path: string
  card: HomeCard | null
  items: BookmarkItem[]
}
type FolderEntry = {
  type: 'folder'
  section: string
  parentCard: HomeCard | null
  pages: PageGroup[]
}
type GroupEntry = TopLevelEntry | FolderEntry

const grouped = computed((): GroupEntry[] => {
  // Collect bookmarks by path
  const byPath = new Map<string, BookmarkItem[]>()

  for (const bm of bookmarks.value) {
    if (!byPath.has(bm.path)) byPath.set(bm.path, [])

    byPath.get(bm.path)!.push(bm)
  }

  // Separate into top-level pages and folder sub-pages (those with a section field)
  const topPages: string[] = []
  const folderMap = new Map<string, string[]>() // section → paths

  for (const path of byPath.keys()) {
    const card = getPageCard(path)

    if (card?.section) {
      if (!folderMap.has(card.section)) folderMap.set(card.section, [])

      folderMap.get(card.section)!.push(path)
    } else {
      topPages.push(path)
    }
  }

  // Sort top-level pages by exact sidebar position
  topPages.sort((a, b) => sidebarIndex(a) - sidebarIndex(b))

  // Build folder entries, sorted by parent card's sidebar position
  const folderEntries: FolderEntry[] = [...folderMap.entries()]
    .map(([section, paths]) => {
      const parentCard = homeCards.find((c) => c.title === section && !c.section) ?? null
      const sortedPages = [...paths]
        .sort((a, b) => sidebarIndex(a) - sidebarIndex(b))
        .map((path) => ({
          path,
          card: getPageCard(path),
          items: byPath.get(path)!
        }))
      return {
        type: 'folder' as const,
        section,
        parentCard,
        pages: sortedPages
      }
    })
    .sort(
      (a, b) =>
        sidebarIndex(a.parentCard?.link ?? '') - sidebarIndex(b.parentCard?.link ?? '')
    )

  // Merge top-level and folder entries in sidebar order
  const topEntries: TopLevelEntry[] = topPages.map((path) => ({
    type: 'page' as const,
    path,
    card: getPageCard(path),
    items: byPath.get(path)!
  }))

  return [...topEntries, ...folderEntries].sort((a, b) => {
    const ai =
      a.type === 'page' ? sidebarIndex(a.path) : sidebarIndex(a.parentCard?.link ?? '')
    const bi =
      b.type === 'page' ? sidebarIndex(b.path) : sidebarIndex(b.parentCard?.link ?? '')
    return ai - bi
  })
})
</script>

<template>
  <div v-if="bookmarks.length === 0" class="bookmarks-empty">
    <span class="bookmarks-empty-kaomoji">(˶ᵔ ᵕ ᵔ˶)</span>
    <p class="bookmarks-empty-hint bookmarks-empty-hint--desktop">
      Tip: Hover over any primary heading under <strong>On this page</strong> and click
      <span
        class="i-hugeicons:bookmark-01 bookmarks-empty-inline-icon"
        aria-hidden="true"
      />
      to bookmark it.
    </p>
    <p class="bookmarks-empty-hint bookmarks-empty-hint--mobile">
      Tip: Find the page headings in <strong>All pages</strong> or
      <strong>On this page</strong>, then tap
      <span
        class="i-hugeicons:bookmark-01 bookmarks-empty-inline-icon"
        aria-hidden="true"
      />
      next to any primary heading to bookmark it.
    </p>
    <p class="bookmarks-empty-hint bookmarks-empty-hint--tablet">
      Save sections from the page headings on a phone or the page outline on a wider
      screen.
    </p>
  </div>
  <div v-else class="bookmarks-groups">
    <template
      v-for="group in grouped"
      :key="group.type === 'page' ? group.path : group.section"
    >
      <!-- Top-level page (no folder) -->
      <div v-if="group.type === 'page'" class="bookmarks-group">
        <h3 class="bookmarks-group-title">
          <span
            v-if="group.card"
            :class="cardIconToClass(group.card.icon)"
            class="bookmarks-group-icon"
          />
          <span v-else class="i-hugeicons:file-text bookmarks-group-icon" />
          <span class="bookmarks-group-text">{{ group.card?.title ?? group.path }}</span>
        </h3>
        <ul class="bookmarks-list">
          <li v-for="bm in group.items" :key="bm.anchor" class="bookmarks-item">
            <a
              class="bookmarks-item-link"
              :href="bm.path + '#' + bm.anchor"
              @click="emit('navigate')"
            >
              <span
                class="i-hugeicons:hash bookmarks-item-icon"
                aria-hidden="true"
                :style="{
                  width: '12px',
                  height: '12px',
                  minWidth: '12px',
                  minHeight: '12px'
                }"
              />
              {{ bm.title }}
            </a>
            <button
              type="button"
              class="bookmarks-item-remove"
              :aria-label="`Remove bookmark for ${bm.title}`"
              @click.stop="remove(bm.anchor, bm.path)"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </li>
        </ul>
      </div>

      <!-- Folder group (e.g. Guides, Glossary) -->
      <div v-else class="bookmarks-group">
        <h3 class="bookmarks-group-title">
          <span
            v-if="group.parentCard"
            :class="cardIconToClass(group.parentCard.icon)"
            class="bookmarks-group-icon"
          />
          <span v-else class="i-hugeicons:folder-01 bookmarks-group-icon" />
          <span class="bookmarks-group-text">{{ group.section }}</span>
        </h3>
        <div v-for="page in group.pages" :key="page.path" class="bookmarks-sub-group">
          <h4 class="bookmarks-sub-title">{{ page.card?.title ?? page.path }}</h4>
          <ul class="bookmarks-list">
            <li v-for="bm in page.items" :key="bm.anchor" class="bookmarks-item">
              <a
                class="bookmarks-item-link"
                :href="bm.path + '#' + bm.anchor"
                @click="emit('navigate')"
              >
                <span
                  class="i-hugeicons:hash bookmarks-item-icon"
                  aria-hidden="true"
                  :style="{
                    width: '12px',
                    height: '12px',
                    minWidth: '12px',
                    minHeight: '12px'
                  }"
                />
                {{ bm.title }}
              </a>
              <button
                type="button"
                class="bookmarks-item-remove"
                :aria-label="`Remove bookmark for ${bm.title}`"
                @click.stop="remove(bm.anchor, bm.path)"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.bookmarks-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 360px;
  gap: 10px;
  text-align: center;
  overflow: hidden;
}

.bookmarks-empty-kaomoji {
  font-size: 28px;
  color: var(--wotaku-c-text-3);
  line-height: 1;
  user-select: none;
}

.bookmarks-empty-hint {
  font-size: 13px;
  color: var(--wotaku-c-text-2);
  line-height: 1.6;
  margin: 0;
  white-space: normal;
  overflow-wrap: break-word;
  word-break: break-word;
}

.bookmarks-empty-hint--mobile,
.bookmarks-empty-hint--tablet {
  display: none;
}

.bookmarks-empty-inline-icon {
  display: inline;
  vertical-align: middle;
  position: relative;
  top: -1px;
  width: 13px;
  height: 13px;
  min-width: 13px;
  min-height: 13px;
}

.bookmarks-groups {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bookmarks-sub-group {
  margin-top: 4px;
}

.bookmarks-sub-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
  color: var(--wotaku-c-text-3);
  margin: 6px 0 2px;
  padding: 0 6px 4px;
  user-select: none;
  border-bottom: 1px solid #525252;
}

.bookmarks-group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 16px;
  font-weight: 500;
  color: var(--wotaku-c-text-1);
  margin: 0 0 2px;
  padding: 2px 0;
  user-select: none;
  min-width: 0;
}

.bookmarks-group-icon {
  font-size: 16px;
  color: var(--wotaku-c-text-1);
  flex: none;
}

.bookmarks-group-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.bookmarks-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.bookmarks-item {
  display: flex;
  align-items: center;
  border-radius: 6px;
  transition: background-color 0.15s;
}

.bookmarks-item:hover {
  background: var(--wotaku-c-default-soft);
}

.bookmarks-item-link {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 1;
  padding: 4px 6px;
  font-size: 13px;
  color: var(--wotaku-c-text-2);
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.15s;
  min-width: 0;
}

.bookmarks-item-link:hover {
  color: var(--wotaku-c-brand-1);
}

.bookmarks-item-icon {
  flex: none;
  color: var(--wotaku-c-text-3);
}

.bookmarks-item-remove {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin-right: 4px;
  border: none;
  background: transparent;
  color: var(--wotaku-c-text-3);
  cursor: pointer;
  transition: color 0.15s;
}

.bookmarks-item-remove:hover {
  color: var(--wotaku-c-text-1);
}

@media (max-width: 1279px) {
  .bookmarks-empty-hint--desktop {
    display: none;
  }

  .bookmarks-empty-hint--tablet {
    display: block;
  }
}

@media (max-width: 767px) {
  .bookmarks-empty-hint--mobile {
    display: block;
  }

  .bookmarks-empty-hint--tablet {
    display: none;
  }
}
</style>
