/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export const ON_OFF_OPTIONS = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' }
]

export const BOOLEAN_ON_OFF_OPTIONS = [
  { value: true, label: 'On' },
  { value: false, label: 'Off' }
]

export const DISPLAY_ON_OFF_OPTIONS = [
  { value: 'on', label: 'ON', title: 'On' },
  { value: 'off', label: 'OFF', title: 'Off' }
]

export const PERCENT_OPTIONS = [20, 40, 60, 80, 100].map((value) => ({
  value,
  label: String(value),
  title: `${value}%`
}))
