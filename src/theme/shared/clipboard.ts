/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export async function writeClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // Clipboard API fallback.
    }
  }

  const element = document.createElement('textarea')
  const previouslyFocusedElement = document.activeElement
  element.value = text
  element.setAttribute('readonly', '')
  element.style.contain = 'strict'
  element.style.position = 'absolute'
  element.style.left = '-9999px'
  element.style.fontSize = '12pt'

  const selection = document.getSelection()
  const originalRange =
    selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null

  document.body.appendChild(element)
  element.select()
  element.selectionStart = 0
  element.selectionEnd = text.length

  let copied = false

  try {
    copied = document.execCommand('copy')
  } finally {
    document.body.removeChild(element)

    if (originalRange) {
      selection!.removeAllRanges()
      selection!.addRange(originalRange)
    }

    if (previouslyFocusedElement instanceof HTMLElement) {
      previouslyFocusedElement.focus({ preventScroll: true })
    }
  }

  if (!copied) throw new Error('Clipboard copy failed')
}
