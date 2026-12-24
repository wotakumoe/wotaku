/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { HomeCard } from '../../../shared/constants.ts'
import { escapeCardHtml } from '../../../shared/home-cards.ts'
import { renderCardIcon } from './icon-markup.ts'

export function renderHomeCardsHtml(cards: HomeCard[]) {
  return cards
    .map((card) => {
      const hidden = card.featured ? '' : ' home-card-hidden'
      const icon = renderCardIcon(card.icon)

      return `<div class="item${hidden}" data-card-id="${escapeCardHtml(card.id)}"><a class="card" href="${escapeCardHtml(card.link)}"><article class="box"><div class="icon">${icon}</div><h2 class="title">${escapeCardHtml(card.title)}</h2><p class="details">${escapeCardHtml(card.details)}</p></article></a></div>`
    })
    .join('')
}
