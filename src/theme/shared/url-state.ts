/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export const TAB_QUERY_PARAM = 't'
export const COLLAPSIBLE_QUERY_PARAM = 'c'
export const TABLE_MORE_QUERY_PARAM = 'm'
export const TABLE_ROW_QUERY_PARAM = 'tb'
export const LIST_ITEM_QUERY_PARAM = 'li'

export interface UrlStateOptions {
  tabs?: string[]
  collapsibles?: string[]
  more?: string[]
  row?: string | null
  list?: string | null
  hash?: string | null
}

export interface ShareUrlOptions {
  tabs?: string[]
  collapsibles?: string[]
  more?: string[]
  row?: string
  list?: string
  anchor?: string
}

export function parseAnchorList(value: string | null | undefined) {
  return (
    value
      ?.split(',')
      .map((anchor) => anchor.trim())
      .filter(Boolean) ?? []
  )
}

export function encodeAnchorList(anchors: string[]) {
  return anchors.map((anchor) => encodeURIComponent(anchor)).join(',')
}

function appendParam(parts: string[], key: string, value: unknown) {
  if (Array.isArray(value)) {
    if (value.length) parts.push(`${key}=${encodeAnchorList(value)}`)
    return
  }

  if (typeof value === 'string' && value.trim()) {
    parts.push(`${key}=${encodeURIComponent(value.trim())}`)
  }
}

export function buildPathUrl(
  pathname: string,
  options: {
    tabs?: string[]
    collapsibles?: string[]
    more?: string[]
    row?: string
    list?: string
    hash?: string
  } = {}
) {
  const parts: string[] = []

  appendParam(parts, TAB_QUERY_PARAM, options.tabs ?? [])
  appendParam(parts, COLLAPSIBLE_QUERY_PARAM, options.collapsibles ?? [])
  appendParam(parts, TABLE_MORE_QUERY_PARAM, options.more ?? [])
  appendParam(parts, TABLE_ROW_QUERY_PARAM, options.row)
  appendParam(parts, LIST_ITEM_QUERY_PARAM, options.list)

  const query = parts.length ? `?${parts.join('&')}` : ''
  const hash = options.hash ? `#${encodeURIComponent(options.hash)}` : ''

  return `${pathname}${query}${hash}`
}

export function buildCurrentUrl(
  options: UrlStateOptions = {},
  location: { pathname: string; search: string; hash: string } = window.location
) {
  const params = new URLSearchParams(location.search)
  const current = {
    tabs: parseAnchorList(params.get(TAB_QUERY_PARAM)),
    collapsibles: parseAnchorList(params.get(COLLAPSIBLE_QUERY_PARAM)),
    more: parseAnchorList(params.get(TABLE_MORE_QUERY_PARAM)),
    row: params.get(TABLE_ROW_QUERY_PARAM)?.trim() || null,
    list: params.get(LIST_ITEM_QUERY_PARAM)?.trim() || null
  }

  for (const key of [
    TAB_QUERY_PARAM,
    COLLAPSIBLE_QUERY_PARAM,
    TABLE_MORE_QUERY_PARAM,
    TABLE_ROW_QUERY_PARAM,
    LIST_ITEM_QUERY_PARAM
  ]) {
    params.delete(key)
  }

  const parts = [params.toString()].filter(Boolean)

  appendParam(parts, TAB_QUERY_PARAM, options.tabs ?? current.tabs)
  appendParam(
    parts,
    COLLAPSIBLE_QUERY_PARAM,
    options.collapsibles ?? current.collapsibles
  )
  appendParam(parts, TABLE_MORE_QUERY_PARAM, options.more ?? current.more)
  appendParam(
    parts,
    TABLE_ROW_QUERY_PARAM,
    options.row === undefined ? current.row : options.row
  )
  appendParam(
    parts,
    LIST_ITEM_QUERY_PARAM,
    options.list === undefined ? current.list : options.list
  )

  const query = parts.length ? `?${parts.join('&')}` : ''
  const hash =
    options.hash === undefined
      ? location.hash
      : options.hash
        ? `#${encodeURIComponent(options.hash)}`
        : ''

  return `${location.pathname}${query}${hash}`
}
