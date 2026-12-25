/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export type AppearancePreference = 'auto' | 'light' | 'dark'

export const DEFAULT_APPEARANCE: AppearancePreference = 'auto'

export function normalizeAppearance(value: unknown): AppearancePreference {
  return value === 'light' || value === 'dark' ? value : 'auto'
}

export function resolveIsDark(preference: unknown, systemDark: boolean): boolean {
  const appearance = normalizeAppearance(preference)
  return appearance === 'dark' || (appearance === 'auto' && systemDark)
}

/** Pre-paint script: keep the root class/attribute in sync with the stored theme. */
export function appearanceBootScript(storageKey: string): string {
  return `(() => {
  try {
    const root = document.documentElement;
    const raw = localStorage.getItem(${JSON.stringify(storageKey)});
    const appearance = raw === 'light' || raw === 'dark' ? raw : 'auto';
    const dark = appearance === 'dark' || (appearance === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', dark);
    root.dataset.appearance = appearance;
  } catch {}
})();`
}
