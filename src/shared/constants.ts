/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { HeadConfig } from '@/theme/shared/client'
import type * as DefaultTheme from '@/shared/types/default-theme'
import { APPEARANCE_KEY } from './client.ts'
import {
  AccentBgStorageKey,
  AccentBgStrengthStorageKey,
  AccentColorStorageKey,
  CompactBarFloatStorageKey,
  CompactBarPinnedStorageKey,
  CompactBarStorageKey,
  CompactTableStorageKey,
  TableStripedStorageKey
} from '../theme/shared/constants.ts'
import { accentPalettes } from '../theme/shared/accent-palettes.ts'

export interface HomeCard {
  id: string
  icon: string
  title: string
  details: string
  link: string
  featured?: boolean
  section?: string
}

// @unocss-include
export const homeCards: HomeCard[] = [
  {
    id: 'websites',
    icon: ':hugeicons-global:',
    title: 'Websites',
    details: 'Websites for anime, manga, novels & tokusatsu',
    link: '/websites',
    featured: true
  },
  {
    id: 'software',
    icon: ':hugeicons-blockchain-01:',
    title: 'Software',
    details: 'Software for every Operating System',
    link: '/software',
    featured: true
  },
  {
    id: 'misc',
    icon: ':hugeicons-folder-open:',
    title: 'Misc-sites',
    details: 'Various sites for database, info, tracking news & tools',
    link: '/misc',
    featured: true
  },
  {
    id: 'tools',
    icon: ':hugeicons-wrench-01:',
    title: 'Tools',
    details: 'Software to make life easier',
    link: '/tools'
  },
  {
    id: 'art',
    icon: ':hugeicons-brush:',
    title: 'Art',
    details: 'Everything Art',
    link: '/art'
  },
  {
    id: 'music',
    icon: ':hugeicons-music-3:',
    title: 'Music',
    details: 'Wotaku Music Megathread!',
    link: '/music'
  },
  {
    id: 'games',
    icon: ':hugeicons-gamepad2:',
    title: 'Games',
    details: 'Wotaku Games Megathread!',
    link: '/games'
  },
  {
    id: 'multilingual',
    icon: ':hugeicons-map:',
    title: 'Multilingual',
    details: 'Anime & manga with multi-language support',
    link: '/nonen/multilingual',
    section: 'Non-English'
  },
  {
    id: 'arabic',
    icon: ':hugeicons-map:',
    title: 'Arabic',
    details: 'Anime, manga & novels',
    link: '/nonen/arabic',
    section: 'Non-English'
  },
  {
    id: 'chinese',
    icon: ':hugeicons-map:',
    title: 'Chinese',
    details: 'Anime, manhua & novels',
    link: '/nonen/chinese',
    section: 'Non-English'
  },
  {
    id: 'indian',
    icon: ':hugeicons-map:',
    title: 'Indian',
    details: 'Anime & cartoons',
    link: '/nonen/indian',
    section: 'Non-English'
  },
  {
    id: 'indonesian',
    icon: ':hugeicons-map:',
    title: 'Indonesian',
    details: 'Anime, manga & light novels',
    link: '/nonen/indonesian',
    section: 'Non-English'
  },
  {
    id: 'japanese',
    icon: ':hugeicons-map:',
    title: 'Japanese',
    details: 'Raw manga & direct downloads',
    link: '/nonen/japanese',
    section: 'Non-English'
  },
  {
    id: 'korean',
    icon: ':hugeicons-map:',
    title: 'Korean',
    details: 'Manhwa & anime',
    link: '/nonen/korean',
    section: 'Non-English'
  },
  {
    id: 'turkish',
    icon: ':hugeicons-map:',
    title: 'Turkish',
    details: 'Anime & manga',
    link: '/nonen/turkish',
    section: 'Non-English'
  },
  {
    id: 'vietnamese',
    icon: ':hugeicons-map:',
    title: 'Vietnamese',
    details: 'Anime, comics & novels',
    link: '/nonen/vietnamese',
    section: 'Non-English'
  },
  {
    id: 'albanian',
    icon: ':hugeicons-map:',
    title: 'Albanian',
    details: 'Anime',
    link: '/nonen/albanian',
    section: 'Non-English'
  },
  {
    id: 'catalan',
    icon: ':hugeicons-map:',
    title: 'Catalan',
    details: 'Anime & manga',
    link: '/nonen/catalan',
    section: 'Non-English'
  },
  {
    id: 'french',
    icon: ':hugeicons-map:',
    title: 'French',
    details: 'Anime & manga',
    link: '/nonen/french',
    section: 'Non-English'
  },
  {
    id: 'german',
    icon: ':hugeicons-map:',
    title: 'German',
    details: 'Anime, manga & communities',
    link: '/nonen/german',
    section: 'Non-English'
  },
  {
    id: 'greek',
    icon: ':hugeicons-map:',
    title: 'Greek',
    details: 'Anime',
    link: '/nonen/greek',
    section: 'Non-English'
  },
  {
    id: 'hungarian',
    icon: ':hugeicons-map:',
    title: 'Hungarian',
    details: 'Anime',
    link: '/nonen/hungarian',
    section: 'Non-English'
  },
  {
    id: 'italian',
    icon: ':hugeicons-map:',
    title: 'Italian',
    details: 'Anime, manga & info',
    link: '/nonen/italian',
    section: 'Non-English'
  },
  {
    id: 'lithuanian',
    icon: ':hugeicons-map:',
    title: 'Lithuanian',
    details: 'Anime',
    link: '/nonen/lithuanian',
    section: 'Non-English'
  },
  {
    id: 'polish',
    icon: ':hugeicons-map:',
    title: 'Polish',
    details: 'Anime & apps',
    link: '/nonen/polish',
    section: 'Non-English'
  },
  {
    id: 'portuguese',
    icon: ':hugeicons-map:',
    title: 'Portuguese',
    details: 'Anime, manga & tokusatsu',
    link: '/nonen/portuguese',
    section: 'Non-English'
  },
  {
    id: 'romanian',
    icon: ':hugeicons-map:',
    title: 'Romanian',
    details: 'Anime',
    link: '/nonen/romanian',
    section: 'Non-English'
  },
  {
    id: 'russian',
    icon: ':hugeicons-map:',
    title: 'Russian',
    details: 'Anime, manga & trackers',
    link: '/nonen/russian',
    section: 'Non-English'
  },
  {
    id: 'serbian',
    icon: ':hugeicons-map:',
    title: 'Serbian',
    details: 'Anime, cartoons & manga',
    link: '/nonen/serbian',
    section: 'Non-English'
  },
  {
    id: 'spanish',
    icon: ':hugeicons-map:',
    title: 'Spanish',
    details: 'Anime, manga & light novels',
    link: '/nonen/spanish',
    section: 'Non-English'
  },
  {
    id: 'ukrainian',
    icon: ':hugeicons-map:',
    title: 'Ukrainian',
    details: 'Anime & manga',
    link: '/nonen/ukrainian',
    section: 'Non-English'
  },
  {
    id: 'nsfw',
    icon: ':hugeicons-ban:',
    title: 'NSFW',
    details: 'hen...',
    link: '/nsfw',
    featured: true
  },
  {
    id: 'merch',
    icon: ':hugeicons-shopping-basket-03:',
    title: 'Merch',
    details: 'Everything merch related!',
    link: '/merch'
  },
  {
    id: 'vtuber',
    icon: ':hugeicons-falling-star:',
    title: 'VTuber',
    details: 'Sui-chan wa~',
    link: '/vtuber'
  },
  {
    id: 'ext',
    icon: ':hugeicons-puzzle:',
    title: 'Extensions',
    details: 'Extensions for everything',
    link: '/ext',
    featured: true
  },
  {
    id: 'nonen',
    icon: ':hugeicons-map:',
    title: 'Non-English',
    details: 'Otaku resources for other regions',
    link: '/nonen',
    featured: true
  },
  {
    id: 'guides',
    icon: ':hugeicons-book-key:',
    title: 'Guides',
    details: 'Various technical guides and tutorials',
    link: '/guides',
    featured: true
  },
  {
    id: 'glossary',
    icon: ':hugeicons-book-open-02:',
    title: 'Glossary',
    details: 'Learn the most frequently used otaku terms',
    link: '/glossary',
    featured: true
  },
  {
    id: 'torrenting',
    icon: ':hugeicons-magnet:',
    title: 'Torrenting',
    details: 'All the basic how-tos about torrenting',
    link: '/torrenting'
  },
  {
    id: 'japan',
    icon: ':hugeicons-alphabet-japanese:',
    title: 'Japan',
    details: 'Everything Japan on one page!',
    link: '/japan'
  },
  {
    id: 'faq',
    icon: ':hugeicons-bubble-chat-question:',
    title: 'FAQs',
    details: 'Frequently asked questions about manga and anime',
    link: '/faq'
  },
  {
    id: 'comms',
    icon: ':hugeicons-message-multiple-02:',
    title: 'Communities',
    details: 'More great otaku communities!',
    link: '/comms'
  },
  {
    id: 'credits',
    icon: ':hugeicons-service:',
    title: 'Credits',
    details: 'All the contributors of Wotaku',
    link: '/credits'
  },
  {
    id: 'ext-mihon',
    icon: ':hugeicons-puzzle:',
    title: 'Mihon',
    details: 'Manga',
    link: '/ext/mihon',
    section: 'Extensions'
  },
  {
    id: 'ext-aniyomi',
    icon: ':hugeicons-puzzle:',
    title: 'Aniyomi',
    details: 'Anime & Live Action',
    link: '/ext/aniyomi',
    section: 'Extensions'
  },
  {
    id: 'ext-cloudstream',
    icon: ':hugeicons-puzzle:',
    title: 'Cloudstream',
    details: 'Anime & Live Action',
    link: '/ext/cloudstream',
    section: 'Extensions'
  },
  {
    id: 'ext-echo',
    icon: ':hugeicons-puzzle:',
    title: 'Echo',
    details: 'Music, Anime & Live Action',
    link: '/ext/echo',
    section: 'Extensions'
  },
  {
    id: 'ext-ireader',
    icon: ':hugeicons-puzzle:',
    title: 'IReader',
    details: 'Novels',
    link: '/ext/ireader',
    section: 'Extensions'
  },
  {
    id: 'ext-kotatsu',
    icon: ':hugeicons-puzzle:',
    title: 'Kotatsu',
    details: 'Manga',
    link: '/ext/kotatsu',
    section: 'Extensions'
  },
  {
    id: 'ext-lnreader',
    icon: ':hugeicons-puzzle:',
    title: 'LNReader',
    details: 'Novels',
    link: '/ext/lnreader',
    section: 'Extensions'
  },
  {
    id: 'ext-shosetsu',
    icon: ':hugeicons-puzzle:',
    title: 'Shosetsu',
    details: 'Novels',
    link: '/ext/shosetsu',
    section: 'Extensions'
  },
  {
    id: 'ext-tsundoku',
    icon: ':hugeicons-puzzle:',
    title: 'Tsundoku',
    details: 'Novels',
    link: '/ext/tsundoku',
    section: 'Extensions'
  },
  {
    id: 'ext-aidoku',
    icon: ':hugeicons-puzzle:',
    title: 'Aidoku',
    details: 'Manga & Novels',
    link: '/ext/aidoku',
    section: 'Extensions'
  },
  {
    id: 'ext-paperback',
    icon: ':hugeicons-puzzle:',
    title: 'Paperback',
    details: 'Manga & Novels',
    link: '/ext/paperback',
    section: 'Extensions'
  },
  {
    id: 'ext-mana',
    icon: ':hugeicons-puzzle:',
    title: 'Mana',
    details: 'Manga & Novels',
    link: '/ext/mana',
    section: 'Extensions'
  },
  {
    id: 'ext-suwatte',
    icon: ':hugeicons-puzzle:',
    title: 'Suwatte',
    details: 'Manga & Novels',
    link: '/ext/suwatte',
    section: 'Extensions'
  },
  {
    id: 'ext-sora',
    icon: ':hugeicons-puzzle:',
    title: 'Sora',
    details: 'Anime, Manga, Movies & Novels',
    link: '/ext/sora',
    section: 'Extensions'
  },
  {
    id: 'ext-hayase',
    icon: ':hugeicons-puzzle:',
    title: 'Hayase',
    details: 'Anime',
    link: '/ext/hayase',
    section: 'Extensions'
  },
  {
    id: 'ext-nuvio',
    icon: ':hugeicons-puzzle:',
    title: 'Nuvio',
    details: 'Anime, Live Action & others',
    link: '/ext/nuvio',
    section: 'Extensions'
  },
  {
    id: 'ext-seanime',
    icon: ':hugeicons-puzzle:',
    title: 'Seanime',
    details: 'Anime, Manga, Novels & Live Action',
    link: '/ext/seanime',
    section: 'Extensions'
  },
  {
    id: 'ext-stremio',
    icon: ':hugeicons-puzzle:',
    title: 'Stremio',
    details: 'Movies & Series',
    link: '/ext/stremio',
    section: 'Extensions'
  },
  {
    id: 'glossary-general',
    icon: ':hugeicons-book-open-02:',
    title: 'General Glossary',
    details: 'Basic otaku-related terms',
    link: '/glossary/general',
    section: 'Glossary'
  },
  {
    id: 'glossary-anime',
    icon: ':hugeicons-book-open-02:',
    title: 'Anime Glossary',
    details: 'Season, release and production terms',
    link: '/glossary/anime',
    section: 'Glossary'
  },
  {
    id: 'glossary-manga',
    icon: ':hugeicons-book-open-02:',
    title: 'Manga Glossary',
    details: 'Panel, release and scanlation terms',
    link: '/glossary/manga',
    section: 'Glossary'
  },
  {
    id: 'glossary-audio',
    icon: ':hugeicons-book-open-02:',
    title: 'Audio Glossary',
    details: 'Audio files, software and hardware terms',
    link: '/glossary/audio',
    section: 'Glossary'
  },
  {
    id: 'glossary-nsfw',
    icon: ':hugeicons-book-open-02:',
    title: 'NSFW Glossary',
    details: "Things Jesus wouldn't want you to know",
    link: '/glossary/nsfw',
    section: 'Glossary'
  },
  {
    id: 'guides-discrip',
    icon: ':hugeicons-book-key:',
    title: 'Disc Ripping',
    details: 'Guide on how to rip Discs and conversions to MKV and ISO formats',
    link: '/guides/anime/discrip',
    section: 'Guides'
  },
  {
    id: 'guides-cubari',
    icon: ':hugeicons-book-key:',
    title: 'Cubari Guide',
    details: 'How to proxy comics through Cubari.moe',
    link: '/guides/manga/cubari',
    section: 'Guides'
  },
  {
    id: 'guides-comicinfo',
    icon: ':hugeicons-book-key:',
    title: 'Digital Comic Info',
    details: 'Information about digital comic publishers & resolutions',
    link: '/guides/manga/comicinfo',
    section: 'Guides'
  },
  {
    id: 'guides-mdl',
    icon: ':hugeicons-book-key:',
    title: 'Downloading Manga',
    details: 'How to download manga on PC',
    link: '/guides/manga/mdl',
    section: 'Guides'
  },
  {
    id: 'guides-jxl',
    icon: ':hugeicons-book-key:',
    title: 'JXL Manga Readers',
    details: 'Manga readers with JPEG XL / JXL support for Android, iOS & PC',
    link: '/guides/manga/jxl',
    section: 'Guides'
  },
  {
    id: 'guides-madokami',
    icon: ':hugeicons-book-key:',
    title: 'Madokami Guide',
    details: 'The joining and downloading guide for Madokami',
    link: '/guides/manga/madokami',
    section: 'Guides'
  },
  {
    id: 'guides-imagedit',
    icon: ':hugeicons-book-key:',
    title: 'Manga Image Editing',
    details: 'ImageMagick guide for grayscaling, leveling, and optimizing',
    link: '/guides/manga/imagedit',
    section: 'Guides'
  },
  {
    id: 'guides-opds',
    icon: ':hugeicons-book-key:',
    title: 'OPDS E-reader',
    details: 'How to self-host your library to your Kindle',
    link: '/guides/manga/opds',
    section: 'Guides'
  },
  {
    id: 'guides-transcoding',
    icon: ':hugeicons-book-key:',
    title: 'Transcoding Audio',
    details: 'Basic guide for transcoding audio files',
    link: '/guides/music/transcoding',
    section: 'Guides'
  },
  {
    id: 'guides-adblock',
    icon: ':hugeicons-book-key:',
    title: 'Adblocking & Privacy',
    details: 'Adblocking solutions for every device & VPN listing',
    link: '/guides/tech/adblock',
    section: 'Guides'
  },
  {
    id: 'guides-jdl',
    icon: ':hugeicons-book-key:',
    title: 'JDL2 Ad-Removal',
    details: 'Remove banner & pop-up ads from JDownloader2',
    link: '/guides/tech/jdl',
    section: 'Guides'
  },
  {
    id: 'torrenting-start',
    icon: ':hugeicons-magnet:',
    title: 'Getting Started',
    details: 'Basic how-to torrent guide to get you started',
    link: '/torrenting/start',
    section: 'Torrenting'
  },
  {
    id: 'torrenting-faq',
    icon: ':hugeicons-magnet:',
    title: 'Torrenting FAQs',
    details: 'Common questions about torrenting',
    link: '/torrenting/faq',
    section: 'Torrenting'
  },
  {
    id: 'torrenting-glossary',
    icon: ':hugeicons-magnet:',
    title: 'Torrent Glossary',
    details: 'All the basic torrent related terms',
    link: '/torrenting/glossary',
    section: 'Torrenting'
  },
  {
    id: 'torrenting-nyaa',
    icon: ':hugeicons-magnet:',
    title: 'Nyaa',
    details: 'A tutorial for navigating nyaa',
    link: '/torrenting/nyaa',
    section: 'Torrenting'
  },
  {
    id: 'torrenting-qbit',
    icon: ':hugeicons-magnet:',
    title: 'qBittorrent',
    details: 'Various how-tos for qBittorrent',
    link: '/torrenting/qbit',
    section: 'Torrenting'
  },
  {
    id: 'torrenting-trackers',
    icon: ':hugeicons-magnet:',
    title: 'Trackers',
    details: 'List of public and private trackers',
    link: '/torrenting/trackers',
    section: 'Torrenting'
  },
  {
    id: 'japan-language',
    icon: ':hugeicons-alphabet-japanese:',
    title: 'Learning Japanese',
    details: 'Japanese language learning resources',
    link: '/japan/language',
    section: 'Japan'
  },
  {
    id: 'japan-immersion',
    icon: ':hugeicons-alphabet-japanese:',
    title: 'Immersion',
    details: 'Media to help you learn Japanese',
    link: '/japan/immersion',
    section: 'Japan'
  },
  {
    id: 'japan-software',
    icon: ':hugeicons-alphabet-japanese:',
    title: 'Japan Software',
    details: 'Software to help you learn Japanese',
    link: '/japan/software',
    section: 'Japan'
  },
  {
    id: 'japan-culture',
    icon: ':hugeicons-alphabet-japanese:',
    title: 'Culture',
    details: 'Learn all about Japanese culture, history & customs',
    link: '/japan/culture',
    section: 'Japan'
  }
]

export const hostname: string = 'https://wotaku.wiki'
export const excludedFiles = ['t.md', 'sandbox.md']

export const sidebar: DefaultTheme.Sidebar = [
  {
    text: '<span class="i-hugeicons:global"></span> Websites',
    link: '/websites'
  },
  {
    text: '<span class="i-hugeicons:blockchain-01"></span> Software',
    link: '/software'
  },
  {
    text: '<span class="i-hugeicons:folder-open"></span> Misc-sites',
    link: '/misc'
  },
  {
    text: '<span class="i-hugeicons:wrench-01"></span> Tools',
    link: '/tools'
  },
  {
    text: '<span class="i-hugeicons:brush"></span> Art',
    link: '/art'
  },
  {
    text: '<span class="i-hugeicons:music-3"></span> Music',
    link: '/music'
  },
  {
    text: '<span class="i-hugeicons:gamepad2"></span> Games',
    link: '/games'
  },
  {
    text: '<span class="i-hugeicons:ban"></span> NSFW',
    link: '/nsfw'
  },
  {
    text: '<span class="i-hugeicons:shopping-basket-03"></span> Merch',
    link: '/merch'
  },
  {
    text: '<span class="i-hugeicons:falling-star"></span> VTuber',
    link: '/vtuber'
  },
  {
    text: '<span class="mr-2 w-4 h-4 bg-cover i-hugeicons:map"></span> Non-English',
    collapsed: true,
    link: '/nonen',
    items: [
      { text: 'Multilingual', link: '/nonen/multilingual' },
      {
        text: 'Asia',
        collapsed: true,
        items: [
          { text: 'Arabic', link: '/nonen/arabic' },
          { text: 'Chinese', link: '/nonen/chinese' },
          { text: 'Indian', link: '/nonen/indian' },
          { text: 'Indonesian', link: '/nonen/indonesian' },
          { text: 'Japanese', link: '/nonen/japanese' },
          { text: 'Korean', link: '/nonen/korean' },
          { text: 'Turkish', link: '/nonen/turkish' },
          { text: 'Vietnamese', link: '/nonen/vietnamese' }
        ]
      },
      {
        text: 'Europe',
        collapsed: true,
        items: [
          { text: 'Albanian', link: '/nonen/albanian' },
          { text: 'Catalan', link: '/nonen/catalan' },
          { text: 'French', link: '/nonen/french' },
          { text: 'German', link: '/nonen/german' },
          { text: 'Greek', link: '/nonen/greek' },
          { text: 'Hungarian', link: '/nonen/hungarian' },
          { text: 'Italian', link: '/nonen/italian' },
          { text: 'Lithuanian', link: '/nonen/lithuanian' },
          { text: 'Polish', link: '/nonen/polish' },
          { text: 'Portuguese', link: '/nonen/portuguese' },
          { text: 'Romanian', link: '/nonen/romanian' },
          { text: 'Russian', link: '/nonen/russian' },
          { text: 'Serbian', link: '/nonen/serbian' },
          { text: 'Spanish', link: '/nonen/spanish' },
          { text: 'Ukrainian', link: '/nonen/ukrainian' }
        ]
      }
    ]
  },
  {
    text: '<span class="mr-2 w-4 h-4 bg-cover i-hugeicons:puzzle"></span> Extensions',
    collapsed: true,
    link: '/ext',
    items: [
      {
        text: 'Android',
        collapsed: true,
        items: [
          { text: 'Mihon', link: '/ext/mihon' },
          { text: 'Aniyomi', link: '/ext/aniyomi' },
          { text: 'Cloudstream', link: '/ext/cloudstream' },
          { text: 'Echo', link: '/ext/echo' },
          { text: 'IReader', link: '/ext/ireader' },
          { text: 'Kotatsu', link: '/ext/kotatsu' },
          { text: 'LNReader', link: '/ext/lnreader' },
          { text: 'Shosetsu', link: '/ext/shosetsu' },
          { text: 'Tsundoku', link: '/ext/tsundoku' }
        ]
      },
      {
        text: 'iOS',
        collapsed: true,
        items: [
          { text: 'Aidoku', link: '/ext/aidoku' },
          { text: 'Mana', link: '/ext/mana' },
          { text: 'Paperback', link: '/ext/paperback' },
          { text: 'Suwatte', link: '/ext/suwatte' },
          { text: 'Sora', link: '/ext/sora' }
        ]
      },
      {
        text: 'Multi',
        collapsed: true,
        items: [
          { text: 'Hayase', link: '/ext/hayase' },
          { text: 'Nuvio', link: '/ext/nuvio' },
          { text: 'Seanime', link: '/ext/seanime' },
          { text: 'Stremio', link: '/ext/stremio' }
        ]
      }
    ]
  },
  {
    text: '<span class="mr-2 w-4 h-4 bg-cover i-hugeicons:book-key"></span> Guides',
    collapsed: true,
    link: '/guides',
    items: [
      {
        text: 'Anime',
        collapsed: true,
        items: [{ text: 'Disc Ripping', link: '/guides/anime/discrip' }]
      },
      {
        text: 'Manga',
        collapsed: true,
        items: [
          { text: 'Cubari guide', link: '/guides/manga/cubari' },
          { text: 'Digital Comic Info', link: '/guides/manga/comicinfo' },
          { text: 'Downloading Manga', link: '/guides/manga/mdl' },
          { text: 'JXL Manga Readers', link: '/guides/manga/jxl' },
          { text: 'Madokami', link: '/guides/manga/madokami' },
          { text: 'Manga Image Editing', link: '/guides/manga/imagedit' },
          { text: 'OPDS to E-reader', link: '/guides/manga/opds' }
        ]
      },
      {
        text: 'Music',
        collapsed: true,
        items: [{ text: 'Transcoding Audio', link: '/guides/music/transcoding' }]
      },
      {
        text: 'Technical',
        collapsed: true,
        items: [
          { text: 'Blocking Ads', link: '/guides/tech/adblock' },
          { text: 'JDL2 Ad-removal', link: '/guides/tech/jdl' }
        ]
      }
    ]
  },
  {
    text: '<span class="mr-2 w-4 h-4 bg-cover i-hugeicons:book-open-02"></span> Glossary',
    collapsed: true,
    link: '/glossary',
    items: [
      { text: 'General', link: '/glossary/general' },
      { text: 'Anime', link: '/glossary/anime' },
      { text: 'Manga', link: '/glossary/manga' },
      { text: 'Audio', link: '/glossary/audio' },
      { text: 'NSFW', link: '/glossary/nsfw' }
    ]
  },
  {
    text: '<span class="mr-2 w-4 h-4 bg-cover i-hugeicons:magnet"></span> Torrenting',
    collapsed: true,
    link: '/torrenting',
    items: [
      { text: 'Getting Started', link: '/torrenting/start' },
      { text: 'FAQs', link: '/torrenting/faq' },
      { text: 'Glossary', link: '/torrenting/glossary' },
      { text: 'Nyaa', link: '/torrenting/nyaa' },
      { text: 'qBittorrent', link: '/torrenting/qbit' },
      { text: `Trackers`, link: '/torrenting/trackers' }
    ]
  },
  {
    text: '<span class="mr-2 w-4 h-4 bg-cover i-hugeicons:alphabet-japanese"></span> Japan',
    collapsed: true,
    link: '/japan',
    items: [
      { text: 'Language', link: '/japan/language' },
      { text: 'Immersion', link: '/japan/immersion' },
      { text: 'Software', link: '/japan/software' },
      { text: 'Culture', link: '/japan/culture' }
    ]
  },
  {
    text: '<span class="i-hugeicons:bubble-chat-question"></span> FAQs',
    link: '/faq'
  },
  {
    text: '<span class="i-hugeicons:message-multiple-02"></span> Communities',
    link: '/comms'
  },
  {
    text: '<span class="i-hugeicons:service"></span> Credits',
    link: '/credits'
  }
]

const accentThemeScript = `(() => {
  try {
    const palettes = ${JSON.stringify(accentPalettes)}
    const accent = localStorage.getItem('${AccentColorStorageKey}') || 'ayanami'
    const palette = palettes[accent] || palettes.ayanami
    const storedAppearance = localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)})
    const appearance =
      storedAppearance === 'dark' || storedAppearance === 'light'
        ? storedAppearance
        : 'auto'
    const dark =
      appearance === 'dark' ||
      (appearance === 'auto' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    const shades = 'dark' in palette ? (dark ? palette.dark : palette.light) : palette
    const root = document.documentElement
    const style = root.style

    if (dark) {
      style.setProperty('--wotaku-c-brand-1', shades['400'])
      style.setProperty('--wotaku-c-brand-2', shades['500'])
      style.setProperty('--wotaku-c-brand-3', shades['700'])
      style.setProperty(
        '--wotaku-c-brand-soft',
        'color-mix(in srgb, ' + shades['500'] + ' 20%, transparent)'
      )
      style.setProperty(
        '--wotaku-c-sidebar-active',
        'color-mix(in srgb, ' + shades['500'] + ' 15%, transparent)'
      )
    } else {
      style.setProperty('--wotaku-c-brand-1', shades['500'])
      style.setProperty('--wotaku-c-brand-2', shades['600'])
      style.setProperty('--wotaku-c-brand-3', shades['800'])
      style.setProperty(
        '--wotaku-c-brand-soft',
        'color-mix(in srgb, ' + shades['400'] + ' 40%, transparent)'
      )
      style.setProperty(
        '--wotaku-c-sidebar-active',
        'color-mix(in srgb, ' + shades['800'] + ' 15%, transparent)'
      )
    }

    const match = shades['500'].match(/oklch\\(\\s*[\\d.]+\\s+([\\d.]+)\\s+([\\d.]+)/)
    if (match) {
      style.setProperty('--wotaku-accent-bg-hue', match[2])
      style.setProperty(
        '--wotaku-accent-bg-scale',
        String(Math.min(1, Number(match[1]) / 0.1) * 1.5)
      )
    }

    if (localStorage.getItem('${AccentBgStorageKey}') === 'true') {
      const raw = parseInt(
        localStorage.getItem('${AccentBgStrengthStorageKey}') || '60',
        10
      )
      const strength = Math.min(100, Math.max(1, Number.isFinite(raw) ? raw : 60))
      root.setAttribute('data-accent-bg', '')
      style.setProperty('--wotaku-accent-bg-intensity', String(strength / 100))
    }
  } catch {}
})()`

const sidebarBannerScript = `(() => {
  try {
    const banners = {
      ayanami: 'rei',
      asuka: 'asuka',
      miku: 'miku',
      inanis: 'ina',
      amelia: 'ame',
      baelz: 'bae',
      irys: 'irys',
      suisei: 'suisei'
    }
    const accent = localStorage.getItem('preference-accent-color') || 'ayanami'
    let banner

    if (accent === 'fubuki') {
      const stored = localStorage.getItem('${APPEARANCE_KEY}')
      const appearance =
        stored === 'dark' || stored === 'light' ? stored : 'auto'
      const dark =
        appearance === 'dark' ||
        (appearance === 'auto' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches)
      banner = dark ? 'fubuki' : 'kuro'
    } else {
      banner = banners[accent] || 'rei'
    }

    document.documentElement.style.setProperty(
      '--wk-sidebar-banner',
      'url(/sidebar/' + banner + '.avif)'
    )
  } catch {}
})()`

export const siteConfig = {
  title: 'Wotaku',
  description:
    'Wotaku, your hub for all otaku interests. We list websites for Anime, Manga, Light Novels, Music, Games and Hentai, also Aniyomi and Mihon extensions.',
  lang: 'en-US',
  cleanUrls: true,
  appearance: true,
  titleTemplate: ':title • Wotaku.wiki by Duck',
  head: [
    // Apply the "Effects" preference before first paint to avoid a flash of
    // effects. Effects are on by default; the class strips blur/transitions.
    [
      'script',
      {},
      `(function(){try{localStorage.removeItem('preference-effects');var e=localStorage.getItem('preference-effects-v2');if(e==='off'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('effects-disabled')}catch(e){}})()`
    ],
    // Apply Compact Bar before first paint to avoid a layout flash.
    [
      'script',
      {},
      `(function(){try{if(localStorage.getItem('${CompactBarStorageKey}')==='on'){var r=document.documentElement;r.classList.add('compact-bar');if(localStorage.getItem('${CompactBarFloatStorageKey}')==='on')r.classList.add('compact-bar-float');if(localStorage.getItem('${CompactBarPinnedStorageKey}')!=='on')r.classList.add('compact-bar-hidden')}}catch(e){}})()`
    ],
    // Apply Compact Table before first paint to avoid a layout flash.
    [
      'script',
      {},
      `(function(){try{if(localStorage.getItem('${CompactTableStorageKey}')!=='off')document.documentElement.classList.add('compact-table')}catch(e){}})()`
    ],
    // Apply alternating row colors before first paint when enabled.
    [
      'script',
      {},
      `(function(){try{if(localStorage.getItem('${TableStripedStorageKey}')==='on')document.documentElement.classList.add('table-striped')}catch(e){}})()`
    ],
    ['script', {}, accentThemeScript],
    ['script', {}, sidebarBannerScript],
    ['meta', { name: 'theme-color', content: '#56b4fc' }],
    ['meta', { name: 'og:type', content: 'website' }],
    ['meta', { name: 'og:locale', content: 'en' }],
    ['link', { rel: 'icon', href: '/asset/fav.svg' }],
    [
      'link',
      {
        rel: 'search',
        type: 'application/opensearchdescription+xml',
        title: 'Wotaku',
        href: '/opensearch.xml'
      }
    ],
    // PWA
    ['link', { rel: 'manifest', href: '/manifest.webmanifest' }],
    ['link', { rel: 'apple-touch-icon', href: '/asset/apple-touch-icon.png' }],
    ['link', { rel: 'icon', href: '/asset/fav.svg', type: 'image/svg+xml' }],
    ['link', { rel: 'alternate icon', href: '/asset/fav.svg' }],
    ['link', { rel: 'mask-icon', href: '/asset/fav.svg', color: '#56b4fc' }],
    // prettier-ignore
    [
      'meta',
      {
        name: 'keywords',
        content:
          'Anime, Anime Piracy, Manga, Manga Piracy, VTuber, Hentai, JPOP, Music, Japan, Learning Japanese, Weeb, Otaku'
      }
    ],
    [
      'link',
      {
        rel: 'apple-touch-icon',
        href: '/asset/fav.svg',
        sizes: '192x192'
      }
    ]
  ] satisfies HeadConfig[]
}
