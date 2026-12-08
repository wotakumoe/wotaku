/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { MarkdownExit, Token } from 'markdown-exit'
import { full as emojiPlugin } from 'markdown-it-emoji'
import type { MarkdownOptions } from '../renderer.ts'
import { compatiblePlugin } from './compatibility.ts'

export function emoji(md: MarkdownExit, options: MarkdownOptions['emoji'] = {}) {
  const { defs, enabled = [], shortcuts } = options

  // Keep upstream defaults and bespoke shortcode/emoticon behavior.
  if (
    !defs ||
    !shortcuts ||
    Object.keys(defs).some((name) => !/^[A-Za-z0-9_+-]+$/.test(name)) ||
    Object.values(shortcuts)
      .flat()
      .some((shortcut) => shortcut.includes(':'))
  ) {
    md.use(compatiblePlugin(emojiPlugin), options)
    return
  }

  const allowed = enabled.length ? new Set(enabled) : undefined
  const aliases = new Map<string, string>()
  for (const [name, values] of Object.entries(shortcuts)) {
    if (!defs[name] || (allowed && !allowed.has(name))) continue
    for (const value of [values].flat()) aliases.set(value, name)
  }
  const alternatives = [...aliases.keys()]
    .sort()
    .reverse()
    .map((value) => value.replace(/[.?*+^$[\]\\(){}|-]/g, '\\$&'))
  const pattern = new RegExp([':([A-Za-z0-9_+-]+):', ...alternatives].join('|'), 'g')
  const ucm = md.utils.lib.ucmicro
  const boundary = new RegExp([ucm.Z.source, ucm.P.source, ucm.Cc.source].join('|'))
  md.renderer.rules.emoji = (tokens, idx) => tokens[idx].content
  md.core.ruler.after('linkify', 'emoji', (state) => {
    for (const block of state.tokens) {
      if (block.type !== 'inline' || !block.children) continue

      const children: Token[] = []
      let autolinkLevel = 0

      for (const token of block.children) {
        if (token.info === 'auto') autolinkLevel += token.nesting

        if (token.type !== 'text' || autolinkLevel) {
          children.push(token)
          continue
        }

        pattern.lastIndex = 0
        let end = 0
        let match: RegExpExecArray | null

        while ((match = pattern.exec(token.content))) {
          const shortcut = aliases.get(match[0])
          const name = shortcut || match[1]

          if (
            shortcut &&
            ((match.index > 0 && !boundary.test(token.content[match.index - 1])) ||
              (pattern.lastIndex < token.content.length &&
                !boundary.test(token.content[pattern.lastIndex])))
          )
            continue

          if (!Object.hasOwn(defs, name) || (allowed && !allowed.has(name))) {
            // An unknown shortcode can share its closing colon with a known one.
            pattern.lastIndex = match.index + 1
            continue
          }

          if (match.index > end) {
            const text = new state.Token('text', '', 0)
            text.content = token.content.slice(end, match.index)
            children.push(text)
          }

          const icon = new state.Token('emoji', '', 0)
          icon.markup = name
          icon.content = defs[name]
          children.push(icon)
          end = pattern.lastIndex
        }

        if (!end) children.push(token)
        else if (end < token.content.length) {
          const text = new state.Token('text', '', 0)
          text.content = token.content.slice(end)
          children.push(text)
        }
      }

      block.children = children
    }
  })
}
