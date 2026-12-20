/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export type SegmentValue = string | number | boolean
export type SegmentSize = 'sm' | 'md' | 'lg'

export interface SegmentItem<T extends SegmentValue = SegmentValue> {
  value: T
  label: string
  icon?: string
  ariaLabel?: string
  title?: string
}

export type SegmentInput<T extends SegmentValue = SegmentValue> = string | SegmentItem<T>
