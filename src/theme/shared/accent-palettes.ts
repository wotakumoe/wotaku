/**
 * All Rights Reserved
 *
 * Copyright (c) 2026 taskylizard
 *
 * All rights reserved. This code and its associated files may not be copied, modified, distributed, sublicensed, or used in any form, in whole or in part, without prior written permission from the copyright holder.
 */

export type AccentShades = Record<'400' | '500' | '600' | '700' | '800', string>
export type AccentPalette = AccentShades | { dark: AccentShades; light: AccentShades }

export const accentPalettes: Record<string, AccentPalette> = {
  ayanami: {
    400: 'oklch(0.722 0.105 247.48)',
    500: 'oklch(0.626 0.098 247.46)',
    600: 'oklch(0.523 0.081 246.86)',
    700: 'oklch(0.43 0.066 246.75)',
    800: 'oklch(0.335 0.052 246.76)'
  },
  asuka: {
    400: 'oklch(0.740 0.210 32)',
    500: 'oklch(0.650 0.240 30)',
    600: 'oklch(0.555 0.238 28)',
    700: 'oklch(0.455 0.205 26)',
    800: 'oklch(0.370 0.165 24)'
  },
  irys: {
    400: 'oklch(0.716 0.188 5.18)',
    500: 'oklch(0.659 0.237 8.99)',
    600: 'oklch(0.584 0.229 10.32)',
    700: 'oklch(0.538 0.213 9.67)',
    800: 'oklch(0.475 0.187 5.94)'
  },
  inanis: {
    400: 'oklch(0.762 0.073 302.02)',
    500: 'oklch(0.663 0.102 301.22)',
    600: 'oklch(0.580 0.119 301.34)',
    700: 'oklch(0.508 0.114 301.00)',
    800: 'oklch(0.452 0.094 302.20)'
  },
  baelz: {
    400: 'oklch(0.720 0.215 22.00)',
    500: 'oklch(0.640 0.255 22.00)',
    600: 'oklch(0.555 0.268 22.00)',
    700: 'oklch(0.472 0.248 22.00)',
    800: 'oklch(0.395 0.208 22.00)'
  },
  amelia: {
    400: 'oklch(0.800 0.085 75.49)',
    500: 'oklch(0.710 0.090 72.47)',
    600: 'oklch(0.594 0.085 69.07)',
    700: 'oklch(0.496 0.078 72.12)',
    800: 'oklch(0.391 0.062 68.86)'
  },
  suisei: {
    400: 'oklch(0.827 0.096 224.60)',
    500: 'oklch(0.740 0.119 230.91)',
    600: 'oklch(0.645 0.127 236.29)',
    700: 'oklch(0.548 0.120 241.26)',
    800: 'oklch(0.451 0.106 244.63)'
  },
  miku: {
    400: 'oklch(0.788 0.133 184.43)',
    500: 'oklch(0.711 0.123 185.28)',
    600: 'oklch(0.607 0.104 187.31)',
    700: 'oklch(0.515 0.086 189.60)',
    800: 'oklch(0.441 0.071 190.95)'
  },
  fubuki: {
    dark: {
      400: 'oklch(0.88 0 0)',
      500: 'oklch(0.78 0 0)',
      600: 'oklch(0.68 0 0)',
      700: 'oklch(0.58 0 0)',
      800: 'oklch(0.48 0 0)'
    },
    light: {
      400: 'oklch(0.52 0 0)',
      500: 'oklch(0.42 0 0)',
      600: 'oklch(0.32 0 0)',
      700: 'oklch(0.22 0 0)',
      800: 'oklch(0.12 0 0)'
    }
  }
}
