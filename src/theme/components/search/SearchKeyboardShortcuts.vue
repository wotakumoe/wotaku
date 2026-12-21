<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
defineProps<{
  searchMotionDiv: string | object
  footerMotion: Record<string, unknown>
  translate: (key: string) => string
}>()

defineOptions({ inheritAttrs: false })
</script>

<template>
  <component
    :is="searchMotionDiv"
    class="search-keyboard-shortcuts"
    v-bind="footerMotion"
  >
    <span>
      <kbd :aria-label="translate('modal.footer.navigateUpKeyAriaLabel')">
        <span class="wotaku-icon-arrow-up navigate-icon" />
      </kbd>
      <kbd :aria-label="translate('modal.footer.navigateDownKeyAriaLabel')">
        <span class="wotaku-icon-arrow-down navigate-icon" />
      </kbd>
      {{ translate('modal.footer.navigateText') }}
    </span>
    <span>
      <kbd :aria-label="translate('modal.footer.switchTabsKeyAriaLabel')">
        <span
          class="i-hugeicons:arrow-left-to-line navigate-icon"
          aria-hidden="true"
          :style="{
            width: '14px',
            height: '14px',
            minWidth: '14px',
            minHeight: '14px'
          }"
        />
      </kbd>
      <kbd :aria-label="translate('modal.footer.switchTabsKeyAriaLabel')">
        <span
          class="i-hugeicons:arrow-right-to-line navigate-icon"
          aria-hidden="true"
          :style="{
            width: '14px',
            height: '14px',
            minWidth: '14px',
            minHeight: '14px'
          }"
        />
      </kbd>
      {{ translate('modal.footer.switchTabsText') }}
    </span>
    <span>
      <kbd :aria-label="translate('modal.footer.switchPagesKeyAriaLabel')">
        <span
          class="i-hugeicons:arrow-left-02 navigate-icon"
          aria-hidden="true"
          :style="{
            width: '14px',
            height: '14px',
            minWidth: '14px',
            minHeight: '14px'
          }"
        />
      </kbd>
      <kbd :aria-label="translate('modal.footer.switchPagesKeyAriaLabel')">
        <span
          class="i-hugeicons:arrow-right-02 navigate-icon"
          aria-hidden="true"
          :style="{
            width: '14px',
            height: '14px',
            minWidth: '14px',
            minHeight: '14px'
          }"
        />
      </kbd>
      {{ translate('modal.footer.switchPagesText') }}
    </span>
    <span>
      <kbd :aria-label="translate('modal.footer.selectKeyAriaLabel')">
        <span class="wotaku-icon-corner-down-left navigate-icon" />
      </kbd>
      {{ translate('modal.footer.selectText') }}
    </span>
    <span>
      <kbd :aria-label="translate('modal.footer.closeKeyAriaLabel')"> esc </kbd>
      {{ translate('modal.footer.closeText') }}
    </span>
  </component>
</template>

<style>
.search-keyboard-shortcuts {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: center;
  padding: 8px 12px;
  font-size: 0.75rem;
  color: var(--wotaku-c-text-2);
  user-select: none;
  flex-shrink: 0;
}

@media (max-width: 767px) {
  .search-keyboard-shortcuts {
    display: none;
  }
}

.search-keyboard-shortcuts span {
  display: flex;
  align-items: center;
  gap: 4px;
}

.search-keyboard-shortcuts kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 4px;
  background: var(--wotaku-c-bg-soft);
  font-size: 0.7rem;
  font-family: inherit;
  color: var(--wotaku-c-text-2);
  line-height: 1;
  min-width: 20px;
}

.navigate-icon {
  flex: none;
}
</style>
