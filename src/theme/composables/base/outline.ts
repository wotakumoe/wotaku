/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { getScrollOffset, useRoute } from '@/theme/shared/client'
import type * as DefaultTheme from '@/shared/types/default-theme'
import { onMounted, onUnmounted, onUpdated, type Ref } from 'vue'
import { throttleAndDebounce } from '../../shared/base/utils'
import { useAside } from './aside'

const ignoreRE = /\b(?:WotakuBadge|header-anchor|footnote-ref|ignore-header)\b/

// cached list of anchor elements from resolveHeaders
const resolvedHeaders: { element: HTMLHeadElement; link: string }[] = []

export function resolveTitle(theme: DefaultTheme.Config): string {
  return (
    (typeof theme.outline === 'object' &&
      !Array.isArray(theme.outline) &&
      theme.outline.label) ||
    'On this page'
  )
}

export function getHeaders(
  range: DefaultTheme.Config['outline']
): DefaultTheme.OutlineItem[] {
  const headers = [...document.querySelectorAll('.WotakuDoc :where(h1,h2,h3,h4,h5,h6)')]
    .filter((el) => el.id && el.hasChildNodes())
    .map((el) => {
      const level = Number(el.tagName[1])
      return {
        element: el as HTMLHeadElement,
        title: serializeHeader(el),
        link: '#' + el.id,
        level
      }
    })

  return resolveHeaders(headers, range)
}

function serializeHeader(h: Element): string {
  let ret = ''

  for (const node of h.childNodes) {
    if (node.nodeType === 1) {
      if (ignoreRE.test((node as Element).className)) continue

      ret += node.textContent
    } else if (node.nodeType === 3) {
      ret += node.textContent
    }
  }

  return ret.trim()
}

export function resolveHeaders(
  headers: DefaultTheme.OutlineItem[],
  range?: DefaultTheme.Config['outline']
): DefaultTheme.OutlineItem[] {
  if (range === false) {
    return []
  }

  const levelsRange =
    (typeof range === 'object' && !Array.isArray(range) ? range.level : range) || 2

  const [high, low]: [number, number] =
    typeof levelsRange === 'number'
      ? [levelsRange, levelsRange]
      : levelsRange === 'deep'
        ? [2, 6]
        : levelsRange

  return buildTree(headers, high, low)
}

export function useActiveAnchor(
  container: Ref<HTMLElement | null | undefined>,
  marker: Ref<HTMLElement | null | undefined>
): void {
  const { isAsideEnabled } = useAside()

  const onScroll = throttleAndDebounce(setActiveLink, 100)

  let prevActiveLink: HTMLAnchorElement | null = null

  onMounted(() => {
    requestAnimationFrame(setActiveLink)
    window.addEventListener('scroll', onScroll)
  })

  const route = useRoute()
  let activeRoute = route.path

  onUpdated(() => {
    // Re-apply only on route changes; local updates keep the active link.
    if (route.path === activeRoute) return

    activeRoute = route.path
    activateLink(location.hash)
  })

  onUnmounted(() => {
    window.removeEventListener('scroll', onScroll)
  })

  function setActiveLink() {
    if (!isAsideEnabled.value) {
      return
    }

    const scrollY = window.scrollY
    const innerHeight = window.innerHeight
    const offsetHeight = document.body.offsetHeight
    const isBottom = Math.abs(scrollY + innerHeight - offsetHeight) < 1

    // resolvedHeaders may be repositioned, hidden or fix positioned
    const headers = resolvedHeaders
      .map(({ element, link }) => ({
        link,
        top: getAbsoluteTop(element)
      }))
      .filter(({ top }) => !Number.isNaN(top))
      .sort((a, b) => a.top - b.top)

    // no headers available for active link
    if (!headers.length) {
      activateLink(null)
      return
    }

    // page top
    if (scrollY < 1) {
      activateLink(null)
      return
    }

    // page bottom - highlight last link
    if (isBottom) {
      activateLink(headers[headers.length - 1].link)
      return
    }

    // find the last header above the top of viewport
    let activeLink: string | null = null

    for (const { link, top } of headers) {
      if (top > scrollY + getScrollOffset() + 4) {
        break
      }

      activeLink = link
    }

    activateLink(activeLink)
  }

  function activateLink(hash: string | null) {
    if (prevActiveLink) {
      prevActiveLink.classList.remove('active')
    }

    if (hash == null) {
      prevActiveLink = null
    } else {
      prevActiveLink =
        container.value?.querySelector<HTMLAnchorElement>(
          `a[href="${decodeURIComponent(hash)}"]`
        ) ?? null
    }

    const link = prevActiveLink

    if (link) {
      link.classList.add('active')
      if (marker.value) {
        const markerEl = marker.value
        const offsetParent = markerEl.offsetParent as HTMLElement | null
        if (offsetParent) {
          const linkRect = link.getBoundingClientRect()
          const parentRect = offsetParent.getBoundingClientRect()
          const markerHeight = markerEl.offsetHeight || 18
          const top = linkRect.top - parentRect.top + (linkRect.height - markerHeight) / 2
          markerEl.style.top = `${top}px`
        }
        markerEl.style.opacity = '1'
      }
    } else if (marker.value) {
      marker.value.style.top = '33px'
      marker.value.style.opacity = '0'
    }
  }
}

function getAbsoluteTop(element: HTMLElement): number {
  let offsetTop = 0

  while (element !== document.body) {
    if (element === null) {
      // child element is:
      // - not attached to the DOM (display: none)
      // - set to fixed position (not scrollable)
      // - body or html element (null offsetParent)
      return NaN
    }

    offsetTop += element.offsetTop
    element = element.offsetParent as HTMLElement
  }

  return offsetTop
}

function buildTree(
  data: DefaultTheme.OutlineItem[],
  min: number,
  max: number
): DefaultTheme.OutlineItem[] {
  resolvedHeaders.length = 0

  const result: DefaultTheme.OutlineItem[] = []
  const stack: (DefaultTheme.OutlineItem | { level: number; shouldIgnore: true })[] = []

  data.forEach((item) => {
    const node = { ...item, children: [] }
    let parent = stack[stack.length - 1]

    while (parent && parent.level >= node.level) {
      stack.pop()
      parent = stack[stack.length - 1]
    }

    if (
      node.element.classList.contains('ignore-header') ||
      (parent && 'shouldIgnore' in parent)
    ) {
      stack.push({ level: node.level, shouldIgnore: true })
      return
    }

    if (node.level > max || node.level < min) return

    resolvedHeaders.push({ element: node.element, link: node.link })

    if (parent) parent.children!.push(node)
    else result.push(node)

    stack.push(node)
  })

  return result
}
