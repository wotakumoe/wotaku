<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
defineProps<{
  title?: string
  type?: 'tip' | 'warning' | 'danger'
  anchor?: string
}>()
</script>

<template>
  <details
    class="details custom-block"
    :class="type"
    :data-collapsible-anchor="anchor || undefined"
  >
    <summary>
      <span class="wotaku-icon-chevron-right collapsible-icon" aria-hidden="true" />
      <span class="collapsible-title">{{ title || 'Details' }}</span>
    </summary>
    <slot />
  </details>
</template>

<style scoped>
summary {
  list-style: none;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.details.custom-block > summary {
  min-height: 48px;
  margin: -16px -16px -8px;
  padding: 12px 16px;
  border-radius: 12px;
  line-height: 1.6;
  font-weight: 600;
}

.details.custom-block[open] > summary {
  margin-bottom: 8px;
  border-end-start-radius: 0;
  border-end-end-radius: 0;
  border-bottom: 1px solid var(--wotaku-c-divider);
}

summary:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: -2px;
}

summary::-webkit-details-marker {
  display: none;
}

.collapsible-icon {
  font-size: 18px;
  width: 1em;
  height: 1em;
  flex-shrink: 0;
}

[open] > summary .collapsible-icon {
  transform: rotate(90deg);
}

@media (prefers-reduced-motion: no-preference) {
  .collapsible-icon {
    transition: transform 0.25s;
  }

  html.effects-disabled .collapsible-icon {
    transition: none;
  }
}

/* keeps the header element in one line in excerpts */
.collapsible-title {
  min-width: 0;
}

.details {
  background-color: var(--wotaku-collapsible-bg);
  color: var(--wotaku-collapsible-text);
  border-width: 2px;
  border-color: var(--wotaku-collapsible-border);
}

.tip {
  background-color: var(--wotaku-custom-block-tip-bg);
  color: var(--wotaku-custom-block-tip-text);
  border-color: var(--wotaku-custom-block-tip-border);
}

.warning {
  background-color: var(--wotaku-custom-block-warning-bg);
  color: var(--wotaku-custom-block-warning-text);
  border-color: var(--wotaku-custom-block-warning-border);
}

.danger {
  background-color: var(--wotaku-custom-block-danger-bg);
  color: var(--wotaku-custom-block-danger-text);
  border-color: var(--wotaku-custom-block-danger-border);
}
</style>
