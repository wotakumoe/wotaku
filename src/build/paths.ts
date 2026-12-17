/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { relative, resolve } from 'node:path'

export const repositoryRoot = resolve(import.meta.dirname, '../..')
export const contentRoot = resolve(repositoryRoot, 'src/content')
// Pages live directly in contentRoot; dedicated content buckets live alongside them.
export const pagesRoot = contentRoot
export const markdownRoot = resolve(repositoryRoot, 'src/build/markdown')
export const dataRoot = resolve(repositoryRoot, 'src/build/data')

/**
 * Content directories consumed by dedicated loaders rather than compiled as pages.
 * They sit next to pages in the flat `src/content` layout.
 */
export const nonPageDirectories = new Set([
  'mirrors',
  'related',
  'tooltips',
  'post',
  'public'
])

export function isPageFile(file: string): boolean {
  const relativePath = relative(pagesRoot, file).replaceAll('\\', '/')

  if (relativePath.startsWith('../') || !relativePath.endsWith('.md')) return false

  const [top] = relativePath.split('/')

  return relativePath !== 'README.md' && !nonPageDirectories.has(top)
}
