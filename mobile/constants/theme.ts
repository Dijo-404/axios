import { Platform } from 'react-native'

// Light editorial tokens, the same values as web/app/globals.css.
export const color = {
  cream: '#FFFAF0',
  surfaceSoft: '#FAF5E8',
  surfaceCard: '#F5F0E0',
  card: '#FFFFFF',
  ink: '#0A0A0A',
  body: '#3A3A3A',
  muted: '#6A6A6A',
  hairline: '#E7E1D3',
  hairlineStrong: '#D6CFBF',
  /** Signature card for the guarantee; white text on it. */
  coralOxide: '#AA2D00',
  /** Accent fills and dots only, never text on cream. */
  coral: '#FF7759',
  /** Claimable / paid out; ink text on it. */
  mint: '#A4D4C5',
  mintTint: '#DFEDE1',
  ochreTint: '#F9EAC6',
  coralTint: '#FFE7DB',
  peach: '#FFB084',
  /** Featured panel (the merchant vault); white text on it. */
  teal: '#1A3A3A',
  /** AI / Market Watch; ink text on it. */
  lavender: '#B8A4ED',
  positive: '#15803D',
  error: '#B30000',
  onDark: '#FFFFFF',
  onDarkMuted: 'rgba(255,255,255,0.8)',
} as const

export const radius = { input: 12, card: 16, feature: 24, pill: 999 } as const

export const font = {
  /** Small figures: addresses, field values, labels. */
  mono: Platform.select({ android: 'monospace', ios: 'Menlo', default: 'monospace' }),
  /** Hero amounts. Android's system monospace leaves a full-cell gap around the decimal point at large sizes. */
  hero: { fontWeight: '400', letterSpacing: -2, fontVariant: ['tabular-nums'] },
} as const
