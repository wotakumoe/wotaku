/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

import type { InjectionKey } from 'vue'

/** Marks a DataTable rendered into a static, non-interactive search excerpt. */
export const tablePreviewSymbol: InjectionKey<boolean> = Symbol('table-preview')
