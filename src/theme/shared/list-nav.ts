/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { ref } from 'vue'

/** Current linked/highlighted list item from `?li=`. */
export const selectedListItemKey = ref<string | null>(null)

export function setSelectedListItemKey(key: string | null) {
  selectedListItemKey.value = key
}
