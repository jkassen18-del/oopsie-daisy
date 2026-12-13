/**
 * Oopsie Daisy mobile design tokens.
 *
 * Apple influence: system typography, calm grouped surfaces, generous rhythm.
 * Vercel influence: precise neutral surfaces, fine borders and restrained accents.
 * The Oopsie Daisy palette remains the product identity.
 */
export const brand = {
  navy: "#14264B",
  gold: "#FFB512",
  warmWhite: "#FFFDF7",
  paleGold: "#FFF2C6",
  slate: "#66718A",
  border: "#E7EAF0",
  highSeverity: "#B23A35",
} as const;

export const color = {
  canvas: brand.warmWhite,
  surface: "#FFFFFF",
  surfaceSubtle: "#F7F8FA",
  surfaceRaised: "#FFFFFF",
  text: brand.navy,
  textSecondary: brand.slate,
  textMuted: "#8791A3",
  border: brand.border,
  accent: brand.navy,
  accentSubtle: "#EEF1F7",
  highlight: brand.paleGold,
  highlightText: "#62572F",
  success: "#287A52",
  successSubtle: "#EAF5EE",
  warning: "#946A00",
  warningSubtle: "#FFF5D8",
  danger: brand.highSeverity,
  dangerSubtle: "#FCEDEC",
  inverse: "#FFFFFF",
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 32,
  "4xl": 40,
  "5xl": 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  pill: 999,
} as const;

export const type = {
  caption: 11,
  footnote: 12,
  subheadline: 14,
  body: 16,
  title: 20,
  largeTitle: 30,
  display: 36,
} as const;

export const elevation = {
  subtle: {
    shadowColor: "#14264B",
    shadowOpacity: 0.045,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;
