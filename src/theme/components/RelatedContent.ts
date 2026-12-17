/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import {
  Fragment,
  createVNode,
  defineComponent,
  h,
  isVNode,
  type PropType,
  type VNode,
  type VNodeChild
} from 'vue'
import LinkIcon from './LinkIcon.vue'

export interface RelatedLink {
  href: string
  domain: string
  isOnion: boolean
}

interface IconContext {
  enabled: boolean
  faviconMap: Record<string, string | null>
  onError: (href: string) => void
}

function classListToString(value: unknown): string {
  if (typeof value === 'string') return value

  if (Array.isArray(value)) return value.map(classListToString).join(' ')

  if (value && typeof value === 'object') {
    return Object.entries(value)
      .filter(([, enabled]) => enabled)
      .map(([name]) => name)
      .join(' ')
  }

  return ''
}

function hasIconContent(children: VNode['children']): boolean {
  if (!Array.isArray(children)) return false

  for (const child of children) {
    if (!isVNode(child)) continue

    if (child.type === 'img' || child.type === 'svg') return true

    const cls = classListToString(child.props?.class)

    if (/\b(?:highlight-pill|icon-tip)\b/.test(cls)) return true

    if (hasIconContent(child.children)) return true
  }

  return false
}

function textContent(children: VNode['children']): string {
  if (typeof children === 'string') return children

  if (!Array.isArray(children)) return ''

  return children
    .map((child) => {
      if (typeof child === 'string') return child

      if (isVNode(child)) return textContent(child.children)

      return ''
    })
    .join('')
}

function isPlainExternalLink(vnode: VNode): vnode is VNode & {
  props: Record<string, unknown>
} {
  if (vnode.type !== 'a' || !vnode.props) return false

  const href = vnode.props.href

  if (typeof href !== 'string' || !/^https?:\/\//i.test(href)) return false

  if (typeof window !== 'undefined' && href.startsWith(window.location.origin))
    return false

  if (hasIconContent(vnode.children) || !textContent(vnode.children).trim()) return false

  return true
}

function isOnionUrl(href: string): boolean {
  try {
    return new URL(href).hostname.toLowerCase().endsWith('.onion')
  } catch {
    return /\.onion(\/|$)/i.test(href)
  }
}

function transformNode(node: VNodeChild, ctx: IconContext): VNodeChild {
  if (Array.isArray(node)) return node.map((child) => transformNode(child, ctx))

  if (!isVNode(node)) return node

  if (node.type === Fragment) {
    const children = Array.isArray(node.children)
      ? node.children.map((child) => transformNode(child, ctx))
      : node.children

    return createVNode(Fragment, node.props, children)
  }

  if (isPlainExternalLink(node)) {
    const href = node.props.href as string
    const children = node.children

    const icon = h(LinkIcon, {
      enabled: ctx.enabled,
      src: ctx.enabled ? (ctx.faviconMap[href] ?? null) : null,
      isOnion: isOnionUrl(href),
      onError: () => ctx.onError(href)
    })

    const nextChildren =
      typeof children === 'string'
        ? [icon, children]
        : [
            icon,
            ...(Array.isArray(children)
              ? children.map((child) => transformNode(child, ctx))
              : [])
          ]

    return h('a', node.props, nextChildren)
  }

  if (typeof node.type === 'string' && node.children != null) {
    const children =
      typeof node.children === 'string'
        ? node.children
        : Array.isArray(node.children)
          ? node.children.map((child) => transformNode(child, ctx))
          : node.children

    return h(node.type, node.props, children)
  }

  return node
}

function walkLinks(node: VNodeChild, links: Map<string, RelatedLink>) {
  if (Array.isArray(node)) {
    node.forEach((child) => walkLinks(child, links))
    return
  }

  if (!isVNode(node)) return

  if (isPlainExternalLink(node)) {
    const href = node.props.href as string

    try {
      const domain = new URL(href).hostname.toLowerCase()

      links.set(href, {
        href,
        domain,
        isOnion: domain.endsWith('.onion')
      })
    } catch {
      // Ignore malformed URLs.
    }
  }

  if (node.children && !isPlainExternalLink(node)) {
    walkLinks(node.children as VNodeChild, links)
  }
}

export function collectRelatedLinks(children: VNodeChild): RelatedLink[] {
  const links = new Map<string, RelatedLink>()

  walkLinks(children, links)

  return [...links.values()]
}

export const RelatedContent = defineComponent({
  name: 'RelatedContent',
  props: {
    faviconsEnabled: {
      type: Boolean,
      default: false
    },
    faviconMap: {
      type: Object as PropType<Record<string, string | null>>,
      required: true
    }
  },
  emits: {
    'favicon-error': (href: string) => typeof href === 'string'
  },
  setup(props, { slots, emit }) {
    return () => {
      const nodes = slots.default?.() ?? []
      const ctx: IconContext = {
        enabled: props.faviconsEnabled,
        faviconMap: props.faviconMap,
        onError: (href) => emit('favicon-error', href)
      }

      return createVNode(
        Fragment,
        null,
        nodes.map((node) => transformNode(node, ctx))
      )
    }
  }
})
