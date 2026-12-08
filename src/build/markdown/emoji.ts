/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { IconifyJSON } from '@iconify-json/octicon'
import type { MarkdownRenderer } from '@/theme/shared/client'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { iconTooltips } from './tooltip.ts'

const emojis = [
  'twemoji',
  'octicon',
  'logos',
  'ic',
  'mingcute',
  'mdi',
  'material-symbols',
  'simple-icons',
  'lucide',
  'uil',
  'akar-icons',
  'map',
  'bi',
  'streamline-logos',
  'streamline-ultimate',
  'streamline-sharp',
  'iconoir'
]

// Each alias is [icon, optional tooltip label].
const aliasDefs: Record<string, [string, string?]> = {
  // Operating System
  and: ['simple-icons-android', 'Android'],
  ios: ['simple-icons-apple', 'iOS / iPadOS'],
  win: ['streamline-logos-microsoft-windows-logo-1-solid', 'Windows'],
  app: ['streamline-logos-mac-finder-logo-solid', 'MacOS'],
  lin: ['simple-icons-linux', 'Linux'],
  bsd: ['simple-icons-freebsd', 'BSD'],
  cmd: ['lucide-square-terminal', 'CLI / TUI'],

  // Browser
  ff: ['simple-icons-firefoxbrowser', 'Firefox / Gecko-based'],
  cr: ['simple-icons-googlechrome', 'Chrome / Chromium-based'],
  sfr: ['simple-icons-safari', 'Safari'],
  web: ['mdi-web', 'Website / Web-based'],

  // Program
  py: ['simple-icons-python', 'Python'],
  npm: ['mdi-npm-variant', 'npm'],
  js: ['simple-icons-javascript', 'JavaScript'],
  css: ['mdi-language-css3', 'CSS'],
  dock: ['simple-icons-docker', 'Docker'],

  // Source code
  src: ['mdi-package-variant', 'Source Code'],
  cs: ['mdi-package-variant-closed-remove', 'Closed Source'],

  // Network Type
  ddl: ['material-symbols-cloud-download-outline-rounded', 'Direct / HTTP(S) Download'],
  mag: ['lucide-magnet', 'Torrent / Magnet Download'],
  usnt: ['material-symbols-newspaper-rounded', 'Usenet / NZB download'],

  // Device
  erdr: ['material-symbols-chrome-reader-mode-outline-rounded', 'E-reader'],

  // Manga & Anime
  sync: ['material-symbols-sync', 'Built-in sync system w/ Tracker(s)'],
  msync: ['material-symbols-rule-settings-rounded', 'Sync using MAL-Sync'],
  ie: ['mingcute-transfer-2-fill', 'Import / Export'],
  cmnt: ['ic-round-mode-comment', 'Comment section'],
  frm: ['ic-round-forum', 'Forum'],

  cc: ['map-closed-captioning', 'Soft Subtitle / CC'],
  oc: ['map-open-captioning', 'Hard Subtitle / OC'],
  mdub: ['material-symbols-volume-up-rounded', 'Multi Dub'],
  hd: ['bi-badge-hd-fill', 'Video quality up to 720p'],
  sup: ['mingcute-server-fill', 'Self-uploaded (Own storage or video host)'],
  scrpr: ['mingcute-shovel-fill', 'Scraper (Pulling from other host sites)'],
  tv: ['material-symbols-tv-gen-outline-rounded', 'Native TV support'],
  cast: ['material-symbols-cast-outline', 'TV casting support'],
  dlna: ['mdi-dlna', 'DLNA support'],

  up: ['material-symbols-upload', 'User / scanlator upload'],
  ms: ['material-symbols-file-copy-rounded', 'Multiple chapter sources'],
  ps: [
    'material-symbols-file-copy-outline-rounded',
    'Unlabeled / Poorly labeled / Partial multi-source'
  ],
  ss: ['material-symbols-file-copy-off-rounded', 'Single source'],
  sp: ['lucide-file', 'Single Page Mode'],
  dp: ['lucide-book-open', 'Dual Page Mode'],
  ls: ['lucide-scroll', 'Long-Strip Mode'],
  lsg: ['material-symbols-page-footer-sharp', 'Long-Strip with gaps'],

  // Tracking
  mal: ['simple-icons-myanimelist', 'MyAnimeList'],
  al: ['simple-icons-anilist', 'AniList'],
  k: ['simple-icons-kitsu', 'Kitsu'],
  shiki: ['simple-icons-shikimori', 'Shikimori'],
  simkl: ['simple-icons-simkl', 'Simkl'],
  tmdb: ['simple-icons-themoviedatabase', 'TMDB'],
  lstfm: ['simple-icons-lastdotfm', 'Lastfm'],
  igdb: ['simple-icons-igdb', 'IGDB'],

  // Social
  d: ['simple-icons-discord', 'Discord'],
  f: ['simple-icons-4chan', '4chan'],
  x: ['simple-icons-twitter', 'Twitter'],
  tg: ['simple-icons-telegram', 'Telegram'],
  vk: ['simple-icons-vk', 'VK'],

  // Other Websites
  yt: ['simple-icons-youtube', 'YouTube'],
  steam: ['simple-icons-steam', 'Steam'],
  gog: ['mdi-gog', 'GOG'],
  iarch: ['simple-icons-internetarchive', 'Internet Archive'],
  apple: ['simple-icons-apple', 'Apple product'],
  wikip: ['simple-icons-wikipedia', 'WikiPedia'],

  // Price
  paid: ['streamline-ultimate-cash-payment-bills-bold', "Good ol' money"],
  fm: ['ic-round-add-shopping-cart', 'Freemium'],
  free: ['streamline-sharp-tag-free-circle-remix', 'Has free / demo content'],
  sub: ['ic-round-currency-exchange', 'Subscription'],
  coin: ['akar-icons-coin', 'Coin / Point'],

  // Region
  global: ['twemoji-globe-showing-asia-australia', 'Global'],

  ljp: ['twemoji-flag-japan', 'Japanese'],
  lkr: ['twemoji-flag-south-korea', 'Korean'],
  lcn: ['twemoji-flag-china', 'Chinese'],
  ltw: ['twemoji-flag-taiwan', 'Taiwanese'],
  lfr: ['twemoji-flag-france', 'French'],
  lge: ['twemoji-flag-germany', 'German'],
  len: ['twemoji-flag-united-kingdom', 'English'],
  lru: ['twemoji-flag-russia', 'Russian'],
  lgr: ['twemoji-flag-greece', 'Greek'],
  lpo: ['twemoji-flag-poland', 'Polish'],
  lsp: ['twemoji-flag-spain', 'Spanish'],
  lbr: ['twemoji-flag-brazil', 'Brazilian'],

  ccn: ['twemoji-flag-china', 'China'],
  cuk: ['twemoji-flag-united-kingdom', 'United Kingdom'],
  cge: ['twemoji-flag-germany', 'Germany'],
  cus: ['twemoji-flag-united-states', 'United States'],
  ccy: ['twemoji-flag-cyprus', 'Cyprus'],
  cca: ['twemoji-flag-canada', 'Canada'],
  cjp: ['twemoji-flag-japan', 'Japan'],
  ckr: ['twemoji-flag-south-korea', 'Korea'],
  cswi: ['twemoji-flag-switzerland', 'Switzerland'],
  cswe: ['twemoji-flag-sweden', 'Sweden'],
  cit: ['twemoji-flag-italy', 'Italy'],
  cgib: ['twemoji-flag-gibraltar', 'Gibraltar'],
  cukr: ['twemoji-flag-ukraine', 'Ukraine'],
  cindo: ['twemoji-flag-indonesia', 'Indonesia'],
  cindi: ['twemoji-flag-india', 'India'],
  ctur: ['twemoji-flag-turkiye', 'Turkey'],
  cban: ['twemoji-flag-bangladesh', 'Bangladesh'],
  cfr: ['twemoji-flag-france', 'France'],
  cvie: ['twemoji-flag-vietnam', 'Vietnam'],
  cbr: ['twemoji-flag-brazil', 'Brazil'],

  // Storage
  sgd: ['simple-icons-googledrive', 'Google Drive'],
  sm: ['simple-icons-mega', 'MEGA'],
  smf: ['simple-icons-mediafire', 'MediaFire'],
  host: ['mdi-snail', 'Rate-limited / Paywalled Host'],

  // General
  s: ['twemoji-glowing-star', 'Favorite'],
  e: ['mdi-puzzle', 'Extension'],
  pin: ['mingcute-classify-add-2-fill', 'Extra plugin/script'],
  n: ['material-symbols-science', 'Nightly build'],
  alt: ['ic-round-looks-two', 'Alternative'],
  ero: ['twemoji-no-one-under-eighteen', 'R18'],
  acc: ['material-symbols-person-add', 'Needs account'],
  rss: ['simple-icons-rss', 'RSS Feed'],
  prx: ['material-symbols-directions-alt', 'Proxies / Mirrors'],
  tf: ['mdi-airplane', 'Testflight'],
  rd: ['lucide-external-link', 'Redirect'],
  prev: ['mdi-arrow-right-thick', 'Related to Prior URL'],
  help: ['material-symbols-help', 'Help / Docs'],
  ded: ['twemoji-headstone', 'Inactive / Retired'],
  strm: ['material-symbols-play-circle-outline', 'Stream'],
  lcl: ['iconoir-floppy-disk', 'Local file'],
  batch: ['material-symbols-package-2-outline', 'Batch Download'],
  poke: ['ic-sharp-catching-pokemon', 'Pokedex'],
  yes: ['lucide-check', 'Yes / Available'],
  no: ['lucide-x', 'No / Unavailable']
}

const aliases: Record<string, string> = {}
const aliasLabels: Record<string, string> = {}

for (const [key, [icon, label]] of Object.entries(aliasDefs)) {
  aliases[key] = icon

  if (label) aliasLabels[key] = label
}

// Custom icons using UnoCSS inline collection
const customIconAliases: Record<string, string> = {
  'custom-circle': 'inline-circle'
}

const require = createRequire(import.meta.url)
let definitions: Record<string, string> | undefined

export function getEmojiDefinitions() {
  if (definitions) return definitions

  const defs: Record<string, string> = {}
  // Alias-only consumers (UnoCSS and platform data) need no icon-pack parsing.
  // Retain names, not SVG bodies, when a Markdown renderer needs definitions.
  for (const pack of emojis) {
    const icons: IconifyJSON = JSON.parse(
      readFileSync(require.resolve(`@iconify-json/${pack}/icons.json`), 'utf8')
    )
    for (const key in icons.icons) {
      defs[pack === 'twemoji' ? key : `${pack}-${key}`] = ''
    }
  }

  for (const alias of Object.keys(customIconAliases)) defs[alias] = ''

  for (const [alias, fullName] of Object.entries(aliases)) {
    defs[alias] = defs[fullName] !== undefined ? '' : 'INVALID_ALIAS'
  }

  return (definitions = defs)
}

export { aliases }

export function renderEmojiMarkup(markup: string) {
  const label = aliasLabels[markup] || iconTooltips[markup]

  const tip = label?.replace(/"/g, '&quot;')
  const wrap = (cls: string) =>
    tip
      ? `<span class="icon-tip" data-tip="${tip}" role="img" aria-label="${tip}" tabindex="-1"><span class="${cls}"></span></span>`
      : `<span class="icon"><span class="${cls}"></span></span>`

  if (customIconAliases[markup]) return wrap(`i-${customIconAliases[markup]}`)

  if (aliases[markup]) return wrap(`i-${aliases[markup]}`)

  for (const pack of emojis) {
    if (pack !== 'twemoji' && markup.startsWith(pack + '-')) {
      return wrap(`i-${markup}`)
    }
  }

  // Default to twemoji
  return wrap(`i-twemoji-${markup}`)
}

export function renderEmojiShortcodes(value: string) {
  return value.replace(/:([A-Za-z0-9_+-]+):/g, (match, markup) => {
    const defs = getEmojiDefinitions()
    if (defs[markup] === undefined || defs[markup] === 'INVALID_ALIAS') {
      return match
    }

    return renderEmojiMarkup(markup)
  })
}

export function emojiRender(md: MarkdownRenderer) {
  md.renderer.rules.emoji = (tokens, idx) => {
    const markup = tokens[idx].markup
    return renderEmojiMarkup(markup)
  }
}
