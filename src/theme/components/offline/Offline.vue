<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
function retry() {
  location.reload()
}
</script>

<template>
  <div class="OfflinePage">
    <div class="offline-content">
      <img
        src="/asset/offline.gif"
        alt=""
        width="1280"
        height="720"
        class="offline-art"
      />
      <p class="error-code">Offline</p>
      <h1>Connection lost</h1>
      <p class="error-description">
        Connect to the internet again to read the wiki.
      </p>
      <div class="recovery-actions">
        <button class="recovery-action primary" type="button" @click="retry">
          Refresh
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.OfflinePage {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100svh - var(--wotaku-nav-height));
  padding: 32px 24px 112px;
  color: var(--wotaku-c-text-1);
}

.offline-content {
  width: 100%;
  max-width: 550px;
  text-align: center;
}

.offline-art {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: contain;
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
  font: inherit;
  font-weight: 600;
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
