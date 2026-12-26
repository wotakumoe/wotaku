/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import { reactive } from 'vue'

export const copyToastState = reactive({
  open: false,
  message: '',
  id: 0
})

export function showCopyToast(message = 'Link copied to clipboard') {
  copyToastState.id += 1
  copyToastState.message = message
  copyToastState.open = true
}
