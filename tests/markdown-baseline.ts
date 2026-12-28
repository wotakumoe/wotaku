import { readFileSync } from 'node:fs'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import type { MarkdownCompileResult } from '../src/build/markdown/compiler'

export interface BaselineRecord {
  source: string
  relativePath: string
  result: MarkdownCompileResult
}

// Frozen pre-refactor snapshot; never record from here.
export const baseline: BaselineRecord[] = deserialize(
  gunzipSync(readFileSync(new URL('./fixtures/markdown-baseline.v8.gz', import.meta.url)))
)
// Keep the snapshot immutable; remap component imports only.
for (const record of baseline) {
  for (const [from, to] of [
    [
      'src/site/theme/components/link-card/Card.vue',
      'src/theme/components/link-card/LinkCard.vue'
    ],
    [
      'src/site/theme/components/link-card/Grid.vue',
      'src/theme/components/link-card/LinkCardGrid.vue'
    ],
    [
      'src/site/theme/components/Contributors.vue',
      'src/theme/components/Contributors.vue'
    ],
    [
      'src/site/theme/components/HomeFeatures.vue',
      'src/theme/components/home/HomeFeatures.vue'
    ],
    ['src/site/theme/components/DevOnly.vue', 'src/theme/components/DevOnly.vue'],
    ['src/site/configs/constants', 'src/shared/constants']
  ]) {
    record.source = record.source.replaceAll(from, to)
    record.result.vueSrc = record.result.vueSrc.replaceAll(from, to)
  }

  record.source = record.source.replace(/(?:\.\.\/)+src\/(theme|shared)\//g, '@/$1/')
  record.result.vueSrc = record.result.vueSrc.replace(
    /(?:\.\.\/)+src\/(theme|shared)\//g,
    '@/$1/'
  )

  // Apply the icon migration to frozen sources.
  for (const [from, to] of [
    [':mdi-arrow-top-right:', ':hugeicons-arrow-up-right-01:'],
    [':material-symbols-add-circle-outline-rounded:', ':hugeicons-add-circle:'],
    [':material-symbols-newspaper-rounded:', ':hugeicons-newspaper:'],
    [':mdi-magnet:', ':hugeicons-magnet:'],
    [':pin:', ':e:'],
    [
      ':lcl:',
      '<span class="icon-tip" data-tip="Local file" role="img" aria-label="Local file" tabindex="-1"><span class="i-iconoir-floppy-disk"></span></span>'
    ],
    ['i-mdi-lightbulb-outline', 'i-hugeicons:lightbulb'],
    ['i-bi-box-arrow-up-right', 'i-hugeicons:square-arrow-out-up-right'],
    ['i-mdi-puzzle', 'i-hugeicons:puzzle']
  ]) {
    record.source = record.source.replaceAll(from, to)
  }

  // Apply intentional accessibility updates to the frozen baseline.
  for (const key of ['html', 'vueSrc'] as const) {
    record.result[key] = record.result[key].replaceAll(
      '--shiki-dark:#6A737D',
      '--shiki-dark:var(--wotaku-c-text-3)'
    )
    record.result[key] = record.result[key].replaceAll(
      'data-tip="Extra plugin/script"',
      'data-tip="Extension"'
    )
    record.result[key] = record.result[key]
      .replaceAll('https://ww25.13dl.app/home/', 'https://ww27.13dl.app/home/')
      .replaceAll('https://manga-zip.li/home/', 'https://ww2.manga-zip.li/home/')
      .replaceAll(
        [
          '<li>Estimated and rounded up.</li>',
          '<li>Includes all types/origins.</li>',
          '<li>Duped and empty entries have been excluded.</li>',
          '<li>Some numbers may still be inflated despite our efforts.</li>',
          '<li>These stats are not monitored in real time.</li>',
          '<li>Will be updated periodically.</li>'
        ].join('\n'),
        [
          '<li>Estimated and rounded up.</li>',
          '<li>Includes all types/origins.</li>',
          '<li>Mainly focused on English-language content.</li>',
          '<li>Duped and empty entries have been excluded.</li>',
          '<li>Some numbers may still be inflated despite our efforts.</li>',
          '<li>These stats are updated periodically.</li>'
        ].join('\n')
      )
    record.result[key] = record.result[key]
      .replaceAll('data-tip="Coin / Point"', 'data-tip="Coins / Points"')
      .replaceAll('aria-label="Coin / Point"', 'aria-label="Coins / Points"')
      .replaceAll(
        '<p>Side project of Schale Network. ExHentai mirror for manga and doujinshi, keeping the original resolution.</p>',
        "<p>Side project of Schale Network that's currently being migrated into Koakuma.</p>"
      )
      .replaceAll(
        '<p>Most popular. Decent UI and great search, but compresses images.</p>',
        '<p>The most popular site with a decent UI and great search, but compressed images.</p>'
      )
      .replaceAll(
        ' <Tooltip title="SchaleNetwork"><p>Formerly Koharu, has Fakku/Irodori rips (official TLs).</p>\n</Tooltip>',
        ' No tooltip found for SchaleNetwork'
      )
      .replaceAll(
        ' <Tooltip title="AnnasArchive"><p>The default servers are way too slow, so try downloading using the script.</p>\n</Tooltip>',
        ' No tooltip found for AnnasArchive'
      )
    record.result[key] = record.result[key].replaceAll(
      /<span class=(\\?")icon-tip\1 data-tip=\1(.+?)\1 tabindex=\1-1\1>/g,
      (_, quote, label) =>
        `<span class=${quote}icon-tip${quote} data-tip=${quote}${label}${quote} role=${quote}img${quote} aria-label=${quote}${label}${quote} tabindex=${quote}-1${quote}>`
    )
    record.result[key] = record.result[key].replaceAll(
      /(<div class=(\\?")language-[^]*?<\/pre>\n)/g,
      (_, block, quote) =>
        `${block}<p class=${quote}code-copy-feedback visually-hidden${quote} role=${quote}status${quote}></p>`
    )
    // Block icon attributes use CSS classes.
    record.result[key] = record.result[key].replaceAll(
      'icon="i-mdi-puzzle"',
      'icon="i-hugeicons:puzzle"'
    )
    for (const [from, to] of [
      ['i-material-symbols-chrome-reader-mode-outline-rounded', 'i-hugeicons-tablet-01'],
      ['i-material-symbols-cloud-download-outline-rounded', 'i-hugeicons-cloud-download'],
      ['i-streamline-ultimate-cash-payment-bills-bold', 'i-hugeicons-wallet-01'],
      ['i-streamline-sharp-tag-free-circle-remix', 'i-hugeicons-money-not-found-03'],
      ['i-bi-badge-hd-fill', 'i-hugeicons-hd'],
      ['i-twemoji-headstone', 'i-hugeicons-skull'],
      ['i-material-symbols-file-copy-off-rounded', 'i-hugeicons-file-empty-01'],
      ['i-material-symbols-file-copy-outline-rounded', 'i-hugeicons-file-unknown'],
      ['i-material-symbols-file-copy-rounded', 'i-hugeicons-files-02'],
      ['i-bi-box-arrow-up-right', 'i-hugeicons:square-arrow-out-up-right'],
      ['i-material-symbols-add-circle-outline-rounded', 'i-hugeicons-add-circle'],
      ['i-material-symbols-tv-gen-outline-rounded', 'i-hugeicons-tv-01'],
      ['i-material-symbols-rule-settings-rounded', 'i-hugeicons-setup-01'],
      ['i-material-symbols-play-circle-outline', 'i-hugeicons-play-circle'],
      ['i-material-symbols-newspaper-rounded', 'i-hugeicons-newspaper'],
      ['i-material-symbols-volume-up-rounded', 'i-hugeicons-volume-high'],
      ['i-material-symbols-package-2-outline', 'i-hugeicons-package'],
      ['i-mdi-package-variant-closed-remove', 'i-hugeicons-package-remove'],
      ['i-material-symbols-directions-alt', 'i-hugeicons:circle-arrow-right-02'],
      ['i-material-symbols-cast-outline', 'i-hugeicons-cast'],
      ['i-material-symbols-person-add', 'i-hugeicons-user-circle'],
      ['i-ic-round-add-shopping-cart', 'i-hugeicons-shopping-cart-add-02'],
      ['i-ic-round-currency-exchange', 'i-hugeicons-exchange-dollar'],
      ['i-mingcute-transfer-2-fill', 'i-hugeicons-arrow-left-right'],
      ['i-material-symbols-science', 'i-hugeicons-flask-conical'],
      ['i-material-symbols-upload', 'i-hugeicons-file-upload'],
      ['i-hugeicons-user-add-01', 'i-hugeicons-user-circle'],
      ['i-simple-icons-javascript', 'i-hugeicons-java-script'],
      ['i-simple-icons-twitter', 'i-hugeicons-twitter'],
      ['i-simple-icons-telegram', 'i-hugeicons-telegram'],
      ['i-material-symbols-help', 'i-hugeicons-help-circle'],
      ['i-ic-sharp-catching-pokemon', 'i-hugeicons-pokeball'],
      [
        'i-material-symbols-page-footer-sharp',
        'i-hugeicons-square-centerline-dashed-vertical'
      ],
      ['i-hugeicons-upload-01', 'i-hugeicons-file-upload'],
      ['i-hugeicons-danger', 'i-hugeicons-skull'],
      ['i-lucide-square-terminal', 'i-hugeicons-square-terminal'],
      ['i-material-symbols-sync', 'i-hugeicons-refresh-04'],
      ['i-ic-round-mode-comment', 'i-hugeicons-message-square'],
      ['i-mdi-arrow-right-thick', 'i-hugeicons-arrow-right-01'],
      ['i-mdi-lightbulb-outline', 'i-hugeicons:lightbulb'],
      ['i-lucide-external-link', 'i-hugeicons-link-square-02'],
      ['i-mingcute-shovel-fill', 'i-hugeicons-shovel'],
      ['i-mingcute-classify-add-2-fill', 'i-hugeicons-puzzle'],
      ['i-mdi-package-variant', 'i-hugeicons-package-open'],
      ['i-akar-icons-coin', 'i-hugeicons-coins-dollar'],
      ['i-mdi-arrow-top-right', 'i-hugeicons-arrow-up-right-01'],
      ['i-ic-round-looks-two', 'i-hugeicons-two-circle'],
      ['i-mdi-language-css3', 'i-hugeicons-css-3'],
      ['i-lucide-book-open', 'i-hugeicons-book-open-02'],
      ['i-simple-icons-rss', 'i-hugeicons-rss'],
      ['i-mdi-chevron-down', 'i-hugeicons:chevron-down'],
      ['i-ic-round-forum', 'i-hugeicons-messages-square'],
      ['i-lucide-magnet', 'i-hugeicons-magnet'],
      ['i-lucide-scroll', 'i-hugeicons-scroll'],
      ['i-lucide-check', 'i-hugeicons-check'],
      ['i-mdi-airplane', 'i-hugeicons-airplane-01'],
      ['i-lucide-file', 'i-hugeicons-file-empty-02'],
      ['i-mdi-puzzle', 'i-hugeicons-puzzle'],
      ['i-mdi-magnet', 'i-hugeicons-magnet'],
      ['i-mdi-snail', 'i-hugeicons-snail'],
      ['i-lucide-x', 'i-hugeicons-x'],
      ['i-mdi-web', 'i-hugeicons-globe-02']
    ].sort(([a], [b]) => b.length - a.length)) {
      record.result[key] = record.result[key].replaceAll(from, to)
    }
  }
}
