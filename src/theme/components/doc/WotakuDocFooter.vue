<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { computed } from 'vue'
import { useData } from '../../composables/base/data'
import { usePrevNext } from '../../composables/base/prev-next'
import WotakuLink from '../link/WotakuLink.vue'
import WotakuDocFooterLastUpdated from './WotakuDocFooterLastUpdated.vue'

const { theme, page } = useData()
const control = usePrevNext()

const hasLastUpdated = computed(() => page.value.lastUpdated)
const showFooter = computed(
  () => hasLastUpdated.value || control.value.prev || control.value.next
)
</script>

<template>
  <footer v-if="showFooter" class="WotakuDocFooter">
    <slot name="doc-footer-before" />

    <div v-if="hasLastUpdated" class="edit-info">
      <div v-if="hasLastUpdated" class="last-updated">
        <WotakuDocFooterLastUpdated />
      </div>
    </div>

    <nav
      v-if="control.prev?.link || control.next?.link"
      class="prev-next"
      aria-labelledby="doc-footer-aria-label"
    >
      <span class="visually-hidden" id="doc-footer-aria-label">Pager</span>

      <WotakuLink
        class="pager-link prev"
        :href="control.prev?.link"
        :rel="control.prev?.link ? 'prev' : undefined"
        :aria-disabled="control.prev?.link ? undefined : true"
      >
        <ChevronLeft class="chevron" :size="12" aria-hidden="true" />
        <span class="desc" v-html="theme.docFooter?.prev || 'Previous'"></span>
        <span
          v-if="control.prev?.link"
          class="visually-hidden"
          v-html="control.prev.text"
        ></span>
      </WotakuLink>
      <WotakuLink
        class="pager-link next"
        :href="control.next?.link"
        :rel="control.next?.link ? 'next' : undefined"
        :aria-disabled="control.next?.link ? undefined : true"
      >
        <span
          class="title"
          v-html="control.next?.link ? control.next.text : `You're at the end`"
        ></span>
        <span class="next-action">
          <span class="desc" v-html="theme.docFooter?.next || 'Next'"></span>
          <ChevronRight class="chevron" :size="12" aria-hidden="true" />
        </span>
      </WotakuLink>
    </nav>
  </footer>
</template>

<style scoped>
.WotakuDocFooter {
  margin-top: 64px;
}

.edit-info {
  padding-bottom: 18px;
}

@media (min-width: 640px) {
  .edit-info {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 14px;
  }
}

.prev-next {
  display: flex;
  min-width: 0;
  padding: 4px;
  border-radius: 10px;
  background: var(--wotaku-c-bg-soft);
  font-size: 14px;
}

.pager-link {
  display: flex;
  align-items: center;
  min-height: 64px;
  border-radius: 6px;
  color: var(--wotaku-c-text-1);
  text-decoration: none;
}

.pager-link:focus-visible {
  outline: 2px solid var(--wotaku-c-brand-1);
  outline-offset: 2px;
}

.prev {
  flex-shrink: 0;
  gap: 6px;
  padding-inline: 8px 12px;
}

.next {
  flex: 1;
  min-width: 0;
  justify-content: flex-end;
  border: 1px solid transparent;
  background: var(--wotaku-c-bg);
}

.next-action {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 6px;
  min-height: 32px;
  padding-inline: 8px;
  border-inline-start: 1px solid var(--wotaku-c-divider);
}

.desc,
.chevron {
  color: var(--wotaku-c-text-2);
}

.desc {
  line-height: 20px;
  font-weight: 500;
  letter-spacing: -0.025em;
}

.chevron {
  flex-shrink: 0;
}

:global([dir='rtl']) .chevron {
  transform: scaleX(-1);
}

.title {
  flex: 1;
  min-width: 0;
  padding: 12px 8px;
  overflow-wrap: anywhere;
  text-align: end;
  line-height: 20px;
  font-weight: 600;
}

.pager-link[aria-disabled='true'] {
  opacity: 0.5;
}

@media (hover: hover) {
  .pager-link[href]:hover .desc {
    color: var(--wotaku-c-text-1);
  }

  .next[href]:hover {
    box-shadow: 0 0 0 1px var(--wotaku-c-divider);
  }
}

@media (min-width: 640px) {
  .prev {
    padding-inline: 12px 24px;
  }

  .title {
    padding-inline: 20px;
  }

  .next-action {
    padding-inline: 20px 12px;
  }
}
</style>
