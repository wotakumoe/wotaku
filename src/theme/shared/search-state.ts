/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { useLocalStorage } from '@vueuse/core'
import { ref } from 'vue'

import {
  SearchDetailedListStorageKey,
  SearchHistoryStorageKey,
  SearchHighlightStorageKey,
  SearchModeStorageKey,
  SearchPreloadStorageKey,
  SearchRibbonStorageKey,
  SearchSaveHistoryStorageKey,
  SearchShortPathStorageKey
} from './constants'

export type SearchResultHighlightMode = 'off' | 'soft' | 'solid'
export type SearchSortMode = 'exact' | 'fuzzy' | 'url'
export type SearchExcerptPreload = 'off' | 'next' | 'all'

export interface SearchHistoryEntry {
  query: string
  mode: SearchSortMode
  path?: string[]
  href?: string
  resultText?: string
}

export const searchOpen = ref(false)

export const searchResultHighlightMode = useLocalStorage<SearchResultHighlightMode>(
  SearchHighlightStorageKey,
  'off'
)

export const showDetailedList = useLocalStorage(SearchDetailedListStorageKey, true)

export const searchMode = useLocalStorage<SearchSortMode>(SearchModeStorageKey, 'exact')

// How many result pages get their excerpts rendered ahead of time
export const excerptPreload = useLocalStorage<SearchExcerptPreload>(
  SearchPreloadStorageKey,
  'off'
)

export const shortSearchPath = useLocalStorage(SearchShortPathStorageKey, false)

export const saveHistoryEnabled = useLocalStorage(SearchSaveHistoryStorageKey, false)

export const searchHistory = useLocalStorage<SearchHistoryEntry[]>(
  SearchHistoryStorageKey,
  []
)

export type RibbonStyle = 'tabs' | 'list'

export const ribbonStyle = useLocalStorage<RibbonStyle>(SearchRibbonStorageKey, 'list')

export function openSearch() {
  searchOpen.value = true
}
