<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { nextTick, ref } from 'vue'

import { writeClipboard } from '../../shared/clipboard'
import { showCopyToast } from '../../shared/copy-toast'
import {
  applySettingsBackup,
  createSettingsBackup,
  parseSettingsBackup
} from '../../shared/settings-backup'
import SettingsField from './SettingsField.vue'

const busy = ref<'export' | 'import' | null>(null)
const error = ref('')
const pasting = ref(false)
const pasteText = ref('')
const pasteField = ref<HTMLTextAreaElement>()

async function exportSettings() {
  if (busy.value) return

  busy.value = 'export'
  error.value = ''

  try {
    const backup = createSettingsBackup()
    await writeClipboard(JSON.stringify(backup, null, 2))
    showCopyToast('Settings copied to clipboard')
  } catch {
    error.value =
      "Couldn't copy settings. Check your browser's clipboard permissions and try again."
  } finally {
    busy.value = null
  }
}

function startImport() {
  error.value = ''
  pasteText.value = ''
  pasting.value = true
  void nextTick(() => pasteField.value?.focus())
}

function cancelImport() {
  if (busy.value) return

  pasting.value = false
  pasteText.value = ''
  error.value = ''
}

function importSettings(text = pasteText.value) {
  if (busy.value) return

  const value = text.trim()
  if (!value) {
    error.value = 'Paste a settings backup to import.'
    return
  }

  busy.value = 'import'
  error.value = ''

  try {
    const parsed = parseSettingsBackup(value)

    if (!parsed.ok) {
      error.value = parsed.error
      return
    }

    const applied = applySettingsBackup(parsed.backup)
    if (!applied.ok) {
      error.value = applied.error
      return
    }

    window.location.reload()
  } finally {
    busy.value = null
  }
}

function onPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text/plain') ?? ''
  if (!text.trim()) return

  event.preventDefault()
  pasteText.value = text
  importSettings(text)
}

function onPasteKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return

  event.preventDefault()
  importSettings()
}
</script>

<template>
  <SettingsField
    title="Settings Backup"
    icon="i-hugeicons:database-backup"
    help="Copy modified settings and bookmarks to the clipboard, or restore them from a backup."
  >
    <div
      v-if="!pasting"
      class="settings-backup"
      role="group"
      aria-label="Settings backup"
    >
      <button
        type="button"
        class="settings-backup-button"
        :disabled="busy !== null"
        @click="exportSettings"
      >
        Export
      </button>
      <button
        type="button"
        class="settings-backup-button"
        :disabled="busy !== null"
        @click="startImport"
      >
        Import
      </button>
    </div>
    <div v-else class="settings-backup-paste">
      <textarea
        ref="pasteField"
        v-model="pasteText"
        class="settings-backup-input"
        rows="2"
        placeholder="Paste settings backup here"
        aria-label="Settings backup JSON"
        spellcheck="false"
        @paste="onPaste"
        @keydown="onPasteKeydown"
      />
      <div class="settings-backup" role="group" aria-label="Import settings backup">
        <button
          type="button"
          class="settings-backup-button"
          :disabled="busy !== null"
          @click="importSettings()"
        >
          Import
        </button>
        <button
          type="button"
          class="settings-backup-button"
          :disabled="busy !== null"
          @click="cancelImport"
        >
          Cancel
        </button>
      </div>
    </div>
    <p v-if="error" class="settings-backup-error" role="alert">
      {{ error }}
    </p>
  </SettingsField>
</template>

<style scoped>
.settings-backup-paste {
  display: grid;
  gap: 8px;
}

.settings-backup-input {
  box-sizing: border-box;
  width: 100%;
  min-height: 58px;
  padding: 8px 10px;
  border: 2px solid var(--wotaku-c-divider);
  border-radius: 8px;
  background: var(--wotaku-menu-background-color, var(--wk-c-menu-bg, #f4f4f5));
  color: var(--wotaku-c-text-1);
  font-family: var(--wotaku-font-family-mono);
  font-size: 12px;
  line-height: 1.4;
  resize: none;
  transition: border-color 0.15s;
}

.settings-backup-input::placeholder {
  color: var(--wotaku-c-text-3);
}

.settings-backup-input:focus {
  border-color: var(--wotaku-c-brand-1);
}

.settings-backup {
  --settings-backup-track: var(
    --wotaku-menu-background-color,
    var(--wk-c-menu-bg, #f4f4f5)
  );
  --settings-backup-thumb: var(--wotaku-c-bg);
  --settings-backup-ink: var(--wotaku-c-text-1);
  --settings-backup-shadow: 0 2px 4px 0 #bababa8c;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  height: 36px;
  padding: 3px;
  border-radius: 10px;
  background: var(--settings-backup-track);
}

html.dark .settings-backup {
  --settings-backup-track: var(
    --wotaku-menu-background-color,
    var(--wk-c-menu-bg, #18181b)
  );
  --settings-backup-thumb: var(--wotaku-c-text-1);
  --settings-backup-ink: var(--wotaku-c-bg-elv);
  --settings-backup-shadow: 0 2px 4px 0 #535353db;
}

.settings-backup-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  height: 100%;
  padding: 0 10px;
  border: 0;
  border-radius: 8px;
  background: var(--settings-backup-thumb);
  color: var(--settings-backup-ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  box-shadow: var(--settings-backup-shadow);
  transition:
    opacity 160ms ease,
    transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
}

.settings-backup-button:active:not(:disabled) {
  transform: scale(0.97);
}

.settings-backup-button:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: 2px;
}

.settings-backup-button:disabled {
  opacity: 0.6;
  pointer-events: none;
}

@media (hover: hover) and (pointer: fine) {
  .settings-backup-button:hover:not(:disabled) {
    opacity: 0.88;
  }
}

.settings-backup-error {
  margin: 0;
  color: var(--wotaku-c-red-2, #e5484d);
  font-size: 12px;
  line-height: 1.4;
}

@media (max-width: 767px) {
  .settings-backup {
    height: 44px;
  }

  .settings-backup-button {
    font-size: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-backup-button {
    transition: none;
  }
}
</style>
