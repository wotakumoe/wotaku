<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { ref } from 'vue'
import { openSearch } from '../../shared/search-state'

const playing = ref(false)
</script>

<template>
  <div class="NotFoundPage">
    <div class="not-found-content">
      <img
        :src="playing ? '/asset/404.gif' : '/asset/404-poster.webp'"
        alt=""
        width="640"
        height="360"
        class="not-found-art"
      />
      <button class="animation-toggle" type="button" @click="playing = !playing">
        {{ playing ? 'Pause animation' : 'Play animation' }}
      </button>
      <p class="error-code">404</p>
      <h1>Umm… you shouldn’t be here</h1>
      <p class="error-description">
        This page may have moved, or the link may be incorrect.
      </p>
      <div class="recovery-actions">
        <a class="recovery-action primary" href="/">Back to home</a>
        <button class="recovery-action" type="button" @click="openSearch()">
          Search Wotaku
        </button>
      </div>
      <a class="report-link" href="https://github.com/wotakumoe/wotaku/issues/new">
        Report a broken link
      </a>
    </div>
  </div>
</template>

<style scoped>
.NotFoundPage {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100svh - var(--wotaku-nav-height));
  padding: 32px 24px 112px;
  color: var(--wotaku-c-text-1);
}

.not-found-content {
  width: 100%;
  max-width: 550px;
  text-align: center;
}

.not-found-art {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: contain;
}

.animation-toggle,
.report-link {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  color: var(--wotaku-c-text-2);
  font-size: 14px;
  text-decoration: underline;
  text-underline-offset: 4px;
}

.error-code {
  margin-top: 16px;
  color: var(--wotaku-c-text-2);
  font-size: 14px;
  font-weight: 600;
}

h1 {
  margin-top: 8px;
  font-size: clamp(24px, 5vw, 32px);
  font-weight: 600;
  line-height: 1.2;
  text-wrap: balance;
}

.error-description {
  margin-top: 16px;
  color: var(--wotaku-c-text-2);
  line-height: 1.6;
  text-wrap: pretty;
}

.recovery-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin: 24px 0 12px;
}

.recovery-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 8px 20px;
  border: 1px solid var(--wotaku-c-divider);
  border-radius: 12px;
  background: var(--wotaku-c-bg-soft);
  color: var(--wotaku-c-text-1);
  font-weight: 600;
}

.recovery-action.primary {
  background: var(--wotaku-c-text-1);
  color: var(--wotaku-c-bg);
}

@media (hover: hover) {
  .recovery-action:hover {
    border-color: var(--wotaku-c-text-2);
  }
}

@media (max-width: 480px) {
  .recovery-actions {
    flex-direction: column;
  }
}
</style>
