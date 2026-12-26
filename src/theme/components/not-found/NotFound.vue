<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core'
import { computed, ref } from 'vue'
import Feedback from '../Feedback.vue'

const feedbackOpen = ref(false)
const reportButton = ref<HTMLButtonElement | null>(null)
const mounted = useMounted()
const mediaMobile = useMediaQuery('(max-width: 767px)')
const isMobile = computed(() => mounted.value && mediaMobile.value)
</script>

<template>
  <div class="NotFoundPage">
    <div class="not-found-content">
      <img src="/asset/404.gif" alt="" width="640" height="360" class="not-found-art" />
      <p class="error-code">404</p>
      <h1>
        Umm… you shouldn’t be here
        <img class="ina-emoji" src="/asset/inahuh.png" alt="Inahuh" />
      </h1>
      <p class="error-description">
        This page may have moved, or the link may be incorrect.
      </p>
      <div class="recovery-actions">
        <button
          ref="reportButton"
          class="recovery-action primary"
          type="button"
          :aria-haspopup="isMobile ? 'dialog' : undefined"
          :aria-expanded="feedbackOpen"
          aria-controls="not-found-feedback"
          @click="feedbackOpen = !feedbackOpen"
        >
          Report
        </button>
      </div>
      <div id="not-found-feedback" class="not-found-feedback">
        <Feedback
          :open="feedbackOpen"
          :return-focus="reportButton"
          hide-trigger
          hide-rules
          fixed-type="report"
          @update:open="feedbackOpen = $event"
        />
      </div>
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

.not-found-feedback {
  text-align: left;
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

.ina-emoji {
  display: inline-block;
  width: 1em;
  height: auto;
  vertical-align: -0.125em;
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
  font: inherit;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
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
