<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { useData, useRoute } from '@/theme/shared/client'
import { TabsIndicator } from '@/theme/components/ui'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useLayout } from '../../composables/base/layout'
import { useEffects } from '../../composables/use-effects'
import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import { getSidebarGroups } from '../../shared/base/sidebar'
import { searchOpen } from '../../shared/search-state'
import WotakuDocOutlineItem from '../doc/WotakuDocOutlineItem.vue'
import WotakuLink from '../link/WotakuLink.vue'
import SidebarCard from '../sidebar/SidebarCard.vue'
import WotakuSocialLinks from '../social/WotakuSocialLinks.vue'
import WotakuImage from '../WotakuImage.vue'
import MobileSheet from '../MobileSheet.vue'
import MobileNavigationItem from './MobileNavigationItem.vue'

const {
  mobile,
  mounted,
  island,
  tabs,
  pinned,
  floating,
  goToTopEnabled,
  goToTopProgressValue
} = useMobileNavigation()
const { effectsEnabled } = useEffects()
const { frontmatter, theme, dir } = useData()
const enabled = computed(
  () => mounted.value && mobile.value && frontmatter.value.navbar !== false
)
const goToTopAvailable = computed(
  () => mounted.value && frontmatter.value.navbar !== false
)
const tabbed = computed(() => tabs.value)
const { sidebar, headers, isHome } = useLayout()
const groups = computed(() => getSidebarGroups([...sidebar.value]))
const route = useRoute()
const open = ref(false)
const navigationView = ref('navigation')
const hidden = ref(false)
const showGoToTop = ref(false)
const panel = ref<HTMLElement>()
const navigationButton = ref<HTMLButtonElement>()
const logoLink = computed(() =>
  typeof theme.value.logoLink === 'string'
    ? theme.value.logoLink
    : (theme.value.logoLink?.link ?? '/')
)
let scrollAnchor = 0

function updateGoToTop(y = window.scrollY) {
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight
  const progress =
    maxScroll > 0 ? (Math.min(Math.max(y, 0), maxScroll) / maxScroll) * 100 : 0

  showGoToTop.value = progress >= goToTopProgressValue.value
}

useEventListener(
  globalThis.window,
  'scroll',
  () => {
    // Clamp elastic overscroll; tiny reversals must not flicker the controls.
    const y = Math.max(
      0,
      Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight)
    )
    updateGoToTop(y)

    if (pinned.value) {
      hidden.value = false
      scrollAnchor = y
      return
    }

    if (!island.value || open.value || searchOpen.value) {
      scrollAnchor = y
      return
    }

    if (y < 64 || y + window.innerHeight >= document.documentElement.scrollHeight - 4) {
      hidden.value = false
      scrollAnchor = y
    } else if (hidden.value) {
      scrollAnchor = Math.max(scrollAnchor, y)

      if (scrollAnchor - y >= 48) {
        hidden.value = false
        scrollAnchor = y
      }
    } else {
      scrollAnchor = Math.min(scrollAnchor, y)

      if (y - scrollAnchor >= 80) {
        hidden.value = true
        scrollAnchor = y
      }
    }
  },
  { passive: true }
)

function openNavigation() {
  hidden.value = false
  scrollAnchor = window.scrollY
  open.value = true
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: effectsEnabled.value ? 'smooth' : 'auto' })
}

function onNavigate(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('button')) return

  const link = event.target instanceof Element ? event.target.closest('a[href]') : null

  if (
    !(link instanceof HTMLAnchorElement) ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    link.download ||
    (link.target && link.target !== '_self') ||
    link.origin !== location.origin
  )
    return

  open.value = false
}

function focusNavigation(event: Event) {
  event.preventDefault()
  void nextTick(() => {
    const content = document.getElementById('mobile-navigation-panel')

    if (tabbed.value) {
      content?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
      return
    }

    const link = panel.value?.querySelector<HTMLElement>('[aria-current="page"]')
    const target = link ?? panel.value?.querySelector<HTMLElement>('summary, a[href]')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  })
}

watch(tabbed, () => {
  if (navigationView.value === 'page' && !tabbed.value)
    navigationView.value = 'navigation'
})
watch(enabled, (value) => {
  if (!value) open.value = false

  hidden.value = false
})
watch(pinned, (value) => {
  if (value) hidden.value = false
})
watch(goToTopProgressValue, () => updateGoToTop())
onMounted(() => {
  updateGoToTop()
})
// The bar layout is keyed on the document so the prerendered island is styled
// before hydration, where Vue does not patch mismatched attributes.
if (typeof document !== 'undefined') {
  watch(
    floating,
    (value) => document.documentElement.classList.toggle('mobile-nav-bar', !value),
    { immediate: true }
  )
}
watch(
  () => route.path,
  () => {
    open.value = false
    hidden.value = false
    showGoToTop.value = false
  }
)
watch(searchOpen, (value) => {
  if (value) open.value = false
})
useEventListener(globalThis.window, 'keydown', (event) => {
  if (event.key === 'Tab') hidden.value = false
})
</script>

<template>
  <slot />
  <Teleport to="body">
    <div
      v-if="frontmatter.navbar !== false"
      class="mobile-island"
      :class="{ hidden: hidden || open }"
      :inert="hidden || open"
      :aria-hidden="hidden || open"
      aria-label="Mobile site controls"
      role="group"
      @focusin="hidden = false"
    >
      <WotakuLink :href="logoLink" class="mobile-island-logo" aria-label="Wotaku home">
        <WotakuImage v-if="theme.logo" :image="theme.logo" alt="" />
        <span v-else>W</span>
      </WotakuLink>
      <div id="mobile-island-actions" />
      <button
        ref="navigationButton"
        type="button"
        class="mobile-island-navigation"
        aria-label="Navigation"
        aria-haspopup="dialog"
        :aria-expanded="open"
        aria-controls="mobile-navigation-panel"
        @click="openNavigation()"
      >
        <span
          class="i-hugeicons:menu-01 mobile-island-navigation-icon"
          aria-hidden="true"
        />
      </button>
    </div>
    <button
      v-if="goToTopAvailable && goToTopEnabled"
      type="button"
      class="mobile-go-to-top"
      :class="{ visible: showGoToTop }"
      :aria-hidden="!showGoToTop"
      :tabindex="showGoToTop ? 0 : -1"
      aria-label="Back to top"
      @click="scrollToTop()"
    >
      <span class="i-hugeicons:arrow-up-02 mobile-go-to-top-icon" aria-hidden="true" />
    </button>
  </Teleport>
  <MobileSheet
    v-if="enabled"
    v-model:open="open"
    id="mobile-navigation-panel"
    title="Navigation"
    flush
    body-class="mobile-navigation-sheet-body"
    :return-focus="navigationButton"
    @open-auto-focus="focusNavigation"
  >
    <TabsRoot v-model="navigationView" :dir="dir" class="mobile-navigation-body">
      <TabsList v-if="tabbed" class="mobile-navigation-tabs" aria-label="Menu sections">
        <TabsIndicator />
        <TabsTrigger value="navigation"
          ><span
            class="i-hugeicons:list mobile-navigation-tab-icon"
            aria-hidden="true"
          /><span>All pages</span></TabsTrigger
        >
        <TabsTrigger value="page"
          ><span
            class="i-hugeicons:text-align-left mobile-navigation-tab-icon"
            aria-hidden="true"
          /><span>On this page</span></TabsTrigger
        >
      </TabsList>
      <component
        :is="tabbed ? TabsContent : 'div'"
        v-bind="tabbed ? { value: 'navigation', forceMount: true } : {}"
        v-show="navigationView === 'navigation'"
        class="mobile-navigation-content"
      >
        <nav
          ref="panel"
          class="mobile-navigation-pages"
          aria-label="Site navigation"
          @click.capture="onNavigate"
        >
          <ul>
            <MobileNavigationItem
              v-for="(group, index) in groups"
              :key="group.link ?? group.text ?? `group-${index}`"
              :item="group"
              :headers="tabbed || isHome ? [] : [...headers]"
              :depth="0"
            />
          </ul>
          <SidebarCard />
          <WotakuSocialLinks
            v-if="theme.socialLinks"
            :links="theme.socialLinks"
            class="mobile-navigation-social-links"
          />
        </nav>
      </component>
      <TabsContent
        v-if="tabbed"
        v-show="navigationView === 'page'"
        value="page"
        force-mount
        class="mobile-navigation-content"
      >
        <nav
          v-if="!isHome && headers.length"
          class="mobile-navigation-page-toc"
          aria-label="On this page"
          @click.capture="onNavigate"
        >
          <WotakuDocOutlineItem :headers="[...headers]" root />
        </nav>
        <p v-else class="mobile-navigation-empty">
          No page headings here. Use All pages to explore the site.
        </p>
      </TabsContent>
    </TabsRoot>
  </MobileSheet>
</template>

<style scoped>
.mobile-island {
  --nav-pill-item-size: 40px;
  --nav-pill-icon-size: 18px;
  position: fixed;
  inset-inline: 0;
  bottom: calc(16px + env(safe-area-inset-bottom));
  /* Keep the existing full-screen search overlay above site controls. */
  z-index: 90;
  margin-inline: auto;
  display: flex;
  align-items: center;
  width: max-content;
  max-width: calc(100% - 24px);
  padding: 4px;
  border: 2px solid #3d3d3d;
  border-radius: 28px;
  background: var(--wotaku-c-bg);
  box-shadow:
    0 10px 15px -3px #0002,
    0 4px 6px -4px #0002;
  transition:
    bottom 250ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 200ms;
}
.mobile-island.hidden {
  /* Keep the travel close to the bar's own height so the exit stays visible. */
  bottom: -64px;
  opacity: 0;
  pointer-events: none;
  transition:
    bottom 300ms cubic-bezier(0.4, 0, 0.2, 1),
    opacity 220ms ease;
}
/* Right-hand thumb target that floats above the navigation controls. */
.mobile-go-to-top {
  --mobile-go-to-top-size: 40px;
  --mobile-go-to-top-icon-size: 18px;
  position: fixed;
  right: 16px;
  bottom: calc(80px + env(safe-area-inset-bottom));
  z-index: 89;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--mobile-go-to-top-size);
  height: var(--mobile-go-to-top-size);
  border: 2px solid #3d3d3d;
  border-radius: 50%;
  background: var(--wotaku-sidebar-bg-color);
  color: var(--wotaku-c-text-1);
  box-shadow:
    0 10px 15px -3px #0002,
    0 4px 6px -4px #0002;
  opacity: 0;
  transform: translateY(8px);
  pointer-events: none;
  transition:
    opacity 200ms,
    transform 250ms cubic-bezier(0.16, 1, 0.3, 1);
}
.mobile-go-to-top.visible {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}
.mobile-go-to-top:active {
  transform: scale(0.94);
}
.mobile-go-to-top:focus-visible {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: 2px;
}
html.mobile-nav-bar .mobile-go-to-top {
  bottom: calc(64px + env(safe-area-inset-bottom));
}
@media (min-width: 960px) {
  .mobile-go-to-top,
  html.mobile-nav-bar .mobile-go-to-top {
    right: 24px;
    bottom: 24px;
  }
}
.mobile-go-to-top-icon {
  width: var(--mobile-go-to-top-icon-size);
  height: var(--mobile-go-to-top-icon-size);
  min-width: var(--mobile-go-to-top-icon-size);
  min-height: var(--mobile-go-to-top-icon-size);
}
.mobile-island-logo,
.mobile-island-navigation {
  display: flex;
  justify-content: center;
  align-items: center;
  width: var(--nav-pill-item-size);
  height: var(--nav-pill-item-size);
  flex: none;
  border-radius: 50%;
}
.mobile-island-logo :deep(img) {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.mobile-island-navigation {
  color: var(--wotaku-c-text-1);
  opacity: 0.55;
  transition:
    opacity 0.25s,
    transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.mobile-island-navigation-icon {
  width: var(--nav-pill-icon-size);
  height: var(--nav-pill-icon-size);
  min-width: var(--nav-pill-icon-size);
  min-height: var(--nav-pill-icon-size);
}
.mobile-island-navigation:hover {
  opacity: 1;
}
.mobile-island-navigation:active {
  transform: scale(0.94);
}
.mobile-island-logo:hover {
  background: var(--wotaku-c-default-soft);
}
/* A filtered or transformed ancestor would trap the existing full-screen action panels. */
.mobile-island :deep(.nav-actions) {
  height: var(--nav-pill-item-size);
  padding: 0;
  gap: 0;
  border: 0;
  border-radius: 0;
  background: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
.mobile-island :deep(.nav-action) {
  width: var(--nav-pill-item-size);
}
.mobile-island :deep(.nav-action-btn),
.mobile-island :deep(.bookmarks-btn) {
  border-radius: 50%;
}
:global(.mobile-navigation-sheet-body) {
  display: flex;
  flex-direction: column;
}
.mobile-navigation-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.mobile-navigation-tabs {
  position: relative;
  display: flex;
  flex: none;
  margin: 0 0 12px;
  padding: 0 20px;
  border-bottom: 1px solid var(--wotaku-c-divider);
}
.mobile-navigation-tabs button {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  min-height: 44px;
  padding: 0 4px;
  color: var(--wotaku-c-text-2);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.4;
  white-space: nowrap;
}
.mobile-navigation-tabs button[data-state='active'] {
  color: var(--wotaku-c-text-1);
}
.mobile-navigation-tab-icon {
  width: 18px;
  height: 18px;
  min-width: 18px;
  min-height: 18px;
}
.mobile-navigation-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scroll-padding-block: 8px;
  padding-bottom: 16px;
}
.mobile-navigation-page-toc {
  padding-inline: 24px;
}
.mobile-navigation-page-toc :deep(.outline-link) {
  min-height: 44px;
  display: flex;
  align-items: center;
  white-space: normal;
  line-height: 1.4;
  padding-block: 4px;
}
.mobile-navigation-empty {
  padding: 16px 24px;
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--wotaku-c-text-2);
}
.mobile-navigation-pages {
  padding-inline: 16px;
}
.mobile-navigation-social-links {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--wotaku-c-divider);
}
.mobile-navigation-pages > ul {
  list-style: none;
  display: grid;
  gap: 0;
  margin: 0;
  padding: 0;
}
.mobile-navigation-pages > ul > .mobile-navigation-item {
  padding-bottom: 4px;
}
.mobile-navigation-pages > ul > .mobile-navigation-item + .mobile-navigation-item {
  padding-top: 10px;
}
@media (hover: hover) {
  .mobile-navigation-tabs button:not([data-state='active']):hover {
    color: var(--wotaku-c-text-1);
  }
}
.mobile-island :deep(button:focus-visible),
.mobile-island :deep(a:focus-visible) {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: -2px;
}
:global(.mobile-navigation-sheet-body button:focus-visible),
:global(.mobile-navigation-sheet-body a:focus-visible) {
  outline: 2px solid var(--wotaku-c-text-1);
  outline-offset: -2px;
}
@media (min-width: 768px) and (max-width: 959px) {
  .mobile-island {
    --nav-pill-item-size: 48px;
    --nav-pill-icon-size: 20px;
    border-radius: 32px;
  }
  .mobile-island.hidden {
    bottom: -72px;
  }
  .mobile-island-logo :deep(img) {
    width: 28px;
    height: 28px;
  }
  .mobile-go-to-top {
    --mobile-go-to-top-size: 48px;
    --mobile-go-to-top-icon-size: 20px;
    bottom: calc(88px + env(safe-area-inset-bottom));
  }
  html.mobile-nav-bar .mobile-go-to-top {
    bottom: calc(72px + env(safe-area-inset-bottom));
  }
  .mobile-navigation-tabs button {
    min-height: 48px;
  }
  .mobile-navigation-tab-icon {
    width: 20px;
    height: 20px;
    min-width: 20px;
    min-height: 20px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mobile-island,
  .mobile-island.hidden {
    transition: none;
  }
  .mobile-go-to-top {
    transition: none;
  }
}
html.effects-disabled .mobile-island,
html.effects-disabled .mobile-island.hidden {
  transition: none;
}
html.effects-disabled .mobile-go-to-top {
  transition: none;
}
html.effects-disabled .mobile-island-navigation {
  transition: none;
}
html.effects-disabled .mobile-island-navigation:active {
  transform: none;
}
</style>
