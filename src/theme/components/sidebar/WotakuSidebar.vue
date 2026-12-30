<!--
  All Rights Reserved

  Copyright (c) 2026 taskylizard

  All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
-->

<script lang="ts" setup>
import { useScrollLock } from '@vueuse/core'
import { inBrowser, withBase } from '@/theme/shared/client'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useData } from '../../composables/base/data'
import { useLayout } from '../../composables/base/layout'
import { useCompactBar } from '../../composables/use-compact-bar'
import { useMobileNavigation } from '../../composables/use-mobile-navigation'
import { provideSidebarFlyoutState } from '../../composables/use-sidebar-flyout'
import NavActions from '../nav/NavActions.vue'
import WotakuImage from '../WotakuImage.vue'
import WotakuSidebarGroup from './WotakuSidebarGroup.vue'
import CompactBar from './CompactBar.vue'

const { sidebar, sidebarGroups, hasSidebar } = useLayout()
const { site, theme } = useData()
const { compactBarFloatEnabled, compactBarPinnedEnabled } = useCompactBar()
const { island } = useMobileNavigation()
const { active: flyoutOpen } = provideSidebarFlyoutState()

const logoLink = computed(() =>
  typeof theme.value.logoLink === 'string'
    ? theme.value.logoLink
    : theme.value.logoLink?.link
)
const logoRel = computed(() =>
  typeof theme.value.logoLink === 'string' ? undefined : theme.value.logoLink?.rel
)
const logoTarget = computed(() =>
  typeof theme.value.logoLink === 'string' ? undefined : theme.value.logoLink?.target
)

const props = defineProps<{
  open: boolean
}>()

// a11y: focus Nav element when menu has opened
const navEl = ref<HTMLElement | null>(null)
const isLocked = useScrollLock(inBrowser ? document.body : null)

watch(
  [props, navEl],
  () => {
    if (props.open) {
      isLocked.value = true
      navEl.value?.focus()
    } else isLocked.value = false
  },
  { immediate: true, flush: 'post' }
)

const key = ref(0)

watch(
  sidebarGroups,
  () => {
    key.value += 1
  },
  { deep: true }
)

const hoverZoneEl = ref<HTMLElement | null>(null)
const hovered = ref(false)
const focused = ref(false)
const floatHidden = computed(
  () =>
    compactBarFloatEnabled.value &&
    !island.value &&
    !compactBarPinnedEnabled.value &&
    !hovered.value &&
    !focused.value &&
    !flyoutOpen.value
)

function isInsideSidebar(target: EventTarget | null) {
  return (
    target instanceof Node &&
    (navEl.value?.contains(target) || hoverZoneEl.value?.contains(target))
  )
}

function onPointerEnter() {
  hovered.value = true
}

function onPointerLeave(event: PointerEvent) {
  if (isInsideSidebar(event.relatedTarget)) return
  hovered.value = false
}

function onFocusIn() {
  focused.value = true
}

function onFocusOut(event: FocusEvent) {
  if (isInsideSidebar(event.relatedTarget)) return
  focused.value = false
}

onMounted(() => {
  const root = document.documentElement

  if (!root.classList.contains('compact-bar-float-hidden')) return

  void nextTick(() => root.classList.remove('compact-bar-float-hidden'))
})
</script>

<template>
  <aside
    v-if="sidebar.length"
    class="WotakuSidebar"
    :class="{ open, 'has-content-sidebar': hasSidebar, 'float-hidden': floatHidden }"
    ref="navEl"
    @click.stop
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <div class="compact-bar-rail">
      <div class="compact-bar-curtain" aria-hidden="true" />
      <a
        class="compact-bar-logo"
        :href="logoLink ?? withBase('/')"
        :rel="logoRel"
        :target="logoTarget"
      >
        <WotakuImage v-if="theme.logo" class="logo" :image="theme.logo" />
        <span
          v-else-if="theme.siteTitle"
          class="site-title"
          v-html="theme.siteTitle"
        ></span>
        <span v-else-if="theme.siteTitle === undefined" class="site-title">{{
          site.title
        }}</span>
      </a>
      <CompactBar :items="sidebar" />
    </div>

    <div v-if="compactBarFloatEnabled && !island" class="compact-bar-actions">
      <NavActions placement="sidebar" />
    </div>

    <div v-if="hasSidebar" class="expanded-sidebar">
      <div class="curtain" />

      <nav
        class="nav"
        id="WotakuSidebarNav"
        aria-labelledby="sidebar-aria-label"
        tabindex="-1"
      >
        <span class="visually-hidden" id="sidebar-aria-label"> Sidebar Navigation </span>

        <slot name="sidebar-nav-before" />
        <WotakuSidebarGroup :items="sidebarGroups" :key />
        <slot name="sidebar-nav-after" />
      </nav>
    </div>
  </aside>
  <div
    v-if="compactBarFloatEnabled && !island && sidebar.length"
    ref="hoverZoneEl"
    class="compact-bar-hover-zone"
    aria-hidden="true"
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
  />
</template>

<style scoped>
.WotakuSidebar {
  position: fixed;
  top: var(--wotaku-layout-top-height, 0px);
  bottom: 0;
  left: 0;
  z-index: var(--wotaku-z-index-sidebar);
  padding: 32px 32px 96px;
  width: calc(100vw - 64px);
  max-width: 320px;
  background-color: var(--wotaku-sidebar-bg-color);
  opacity: 0;
  box-shadow: var(--wotaku-c-shadow-3);
  overflow-x: hidden;
  overflow-y: auto;
  transform: translateX(-100%);
  transition:
    opacity 0.5s,
    transform 0.25s ease;
  overscroll-behavior: contain;
}

.WotakuSidebar.open {
  opacity: 1;
  visibility: visible;
  transform: translateX(0);
  transition:
    opacity 0.25s,
    transform 0.5s cubic-bezier(0.19, 1, 0.22, 1);
}

.dark .WotakuSidebar {
  box-shadow: var(--wotaku-shadow-1);
}

html.effects-disabled .WotakuSidebar {
  transition: none !important;
}

.compact-bar-rail {
  display: contents;
}

.compact-bar-curtain,
.compact-bar-logo,
.compact-bar-actions {
  display: none;
}

@media (max-width: 959px) {
  .WotakuSidebar:not(.has-content-sidebar) {
    display: none;
  }
}

@media (min-width: 960px) {
  html.compact-bar .WotakuSidebar {
    display: flex;
    flex-direction: column;
    padding: 0 !important;
    width: var(--wotaku-sidebar-width);
    max-width: 100%;
    height: auto;
    max-height: none;
    background-color: var(--wotaku-sidebar-bg-color);
    opacity: 1;
    visibility: visible;
    /* Override the mobile drawer styles from style.css. */
    border: 0;
    border-right: 1px solid var(--wotaku-c-divider);
    border-radius: 0;
    box-shadow: none;
    --un-translate-x: 0px;
    --un-translate-y: 0px;
    transform: translateX(0);
    backdrop-filter: none;
    overflow: hidden;
  }

  html.compact-bar.dark .WotakuSidebar {
    box-shadow: none;
  }

  html.compact-bar .WotakuSidebar .expanded-sidebar {
    display: none;
  }

  html.compact-bar .compact-bar-curtain {
    display: block;
    position: relative;
    z-index: 2;
    flex-shrink: 0;
    height: var(--wotaku-nav-height);
    background-color: var(--wotaku-sidebar-bg-color);
    pointer-events: none;
  }

  html.compact-bar.compact-bar-float .WotakuSidebar {
    row-gap: 8px;
    top: calc(
      var(--wotaku-layout-top-height, 0px) + var(--wotaku-compact-rail-inset, 12px)
    );
    bottom: var(--wotaku-compact-rail-inset, 12px);
    left: var(--wotaku-compact-rail-inset, 12px);
    padding: 0 !important;
    width: var(--wotaku-compact-rail-width, 58px);
    max-width: 100%;
    height: auto;
    max-height: none;
    background-color: transparent;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    overflow: visible;
  }

  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-rail,
  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-actions {
    box-sizing: border-box;
    width: 100%;
    border: 1px solid var(--wotaku-c-divider);
    border-radius: var(--wotaku-compact-rail-radius, 16px);
    background-color: var(--wotaku-sidebar-bg-color);
    box-shadow: var(--wotaku-shadow-2);
  }

  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-rail {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    min-height: 0;
    padding: var(--wotaku-compact-rail-padding, 8px);
    overflow: hidden;
  }

  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-actions {
    display: block;
    flex: none;
    padding: var(--wotaku-compact-rail-padding, 8px);
  }

  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-curtain {
    display: none;
  }

  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-logo {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    height: 34px;
    margin-bottom: 2px;
    padding: 6px 4px;
    min-width: 0;
    color: var(--wotaku-c-text-1);
    text-decoration: none;
  }

  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-logo :deep(.logo) {
    display: block;
    width: auto;
    max-width: 100%;
    height: 22px;
    margin: 0;
  }

  html.compact-bar.compact-bar-float .WotakuSidebar .compact-bar-logo .site-title {
    min-width: 0;
    overflow: hidden;
    font-size: 13px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (min-width: 960px) {
  .WotakuSidebar {
    padding-top: var(--wotaku-nav-height);
    width: var(--wotaku-sidebar-width);
    max-width: 100%;
    background-color: var(--wotaku-sidebar-bg-color);
    opacity: 1;
    visibility: visible;
    box-shadow: none;
    transform: translateX(0);
  }

  .WotakuSidebar:not(.has-content-sidebar) {
    display: none;
  }
}

@media (min-width: 1440px) {
  .WotakuSidebar {
    padding-left: max(32px, calc((100vw - (var(--wotaku-layout-max-width) - 64px)) / 2));
    width: calc(
      (100vw - (var(--wotaku-layout-max-width) - 64px)) / 2 +
        var(--wotaku-sidebar-width) - 32px
    );
  }
}

@media (min-width: 960px) {
  .curtain {
    position: sticky;
    top: -64px;
    left: 0;
    z-index: 1;
    margin-top: calc(var(--wotaku-nav-height) * -1);
    margin-right: -32px;
    margin-left: -32px;
    height: var(--wotaku-nav-height);
    background-color: var(--wotaku-sidebar-bg-color);
  }
}

.nav {
  outline: 0;
}

.compact-bar-hover-zone {
  display: none;
}

@media (min-width: 960px) {
  html.compact-bar.compact-bar-float .compact-bar-hover-zone {
    display: block;
    position: fixed;
    top: var(--wotaku-layout-top-height, 0px);
    bottom: 0;
    left: 0;
    z-index: calc(var(--wotaku-z-index-sidebar) - 1);
    width: var(--wotaku-sidebar-width, 82px);
  }

  html.compact-bar.compact-bar-float .WotakuSidebar {
    transition:
      transform 250ms cubic-bezier(0.16, 1, 0.3, 1),
      opacity 200ms;
  }

  html.compact-bar.compact-bar-float .WotakuSidebar.float-hidden,
  html.compact-bar.compact-bar-float.compact-bar-float-hidden .WotakuSidebar {
    opacity: 0;
    transform: translateX(calc(-100% - var(--wotaku-compact-rail-inset, 12px) - 16px));
    pointer-events: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  html.compact-bar.compact-bar-float .WotakuSidebar {
    transition: none;
  }
}

html.effects-disabled.compact-bar-float .WotakuSidebar {
  transition: none;
}
</style>
