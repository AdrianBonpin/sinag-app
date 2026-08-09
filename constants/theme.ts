import { Platform } from 'react-native';

// ═══════════════════════════════════════════════════════════════
//  Sinag — Design System Tokens
//  Colors, Glass, Spacing, Typography, Shadows
// ═══════════════════════════════════════════════════════════════

// ─── Spacing Scale (8px base) ────────────────────────────────
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  '2xl': 48,
} as const;

// ─── Typography ────────────────────────────────────────────────
export const FontFamily = {
  serif: 'Ovo',
  sans: 'Cabin',
  sansItalic: 'Cabin-Italic',
  // System fallbacks
  serifFallback: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  sansFallback: Platform.OS === 'ios' ? 'System' : 'sans-serif',
} as const;

export const FontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  md: 18,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
} as const;

export const LineHeight = {
  tight: 1.3,
  normal: 1.5,
  relaxed: 1.6,
  scripture: 1.7,
  loose: 1.8,
} as const;

// ─── Border Radius ─────────────────────────────────────────────
export const Radius = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  '2xl': 24,
  full: 9999,
} as const;

// ─── Color Palette ─────────────────────────────────────────────
// Light Mode
const Light = {
  background: '#FBFBF6',
  surface: '#FFFFFF',
  primary: '#FFDE63',
  secondary: '#BAF082',
  accent: '#799EFF',
  textPrimary: '#171409',
  textSecondary: '#6B6548',
  border: '#E8E6D8',
  highlight: '#FFF8D4',
  tint: '#FFDE63',
  iconDefault: '#6B6548',
  iconSelected: '#FFDE63',
  // Backward-compat aliases
  text: '#171409',
  icon: '#6B6548',
  tabIconDefault: '#6B6548',
  tabIconSelected: '#FFDE63',
} as const;

// Sepia Mode
const Sepia = {
  background: '#F5F0DC',
  surface: '#FAF5E6',
  primary: '#C4A028',
  secondary: '#8AB84E',
  accent: '#5A7FD4',
  textPrimary: '#2A2210',
  textSecondary: '#7A7058',
  border: '#E0D8C0',
  highlight: '#F0E8C8',
  tint: '#C4A028',
  iconDefault: '#7A7058',
  iconSelected: '#C4A028',
  // Backward-compat aliases
  text: '#2A2210',
  icon: '#7A7058',
  tabIconDefault: '#7A7058',
  tabIconSelected: '#C4A028',
} as const;

// Dark Mode
const Dark = {
  background: '#0F0F0B',
  surface: '#1A1A14',
  primary: '#D4A017',
  secondary: '#6A9E2E',
  accent: '#5B8DEF',
  textPrimary: '#F6F4E9',
  textSecondary: '#A8A28E',
  border: '#2A2A22',
  highlight: '#332C14',
  tint: '#D4A017',
  iconDefault: '#A8A28E',
  iconSelected: '#D4A017',
  // Backward-compat aliases
  text: '#F6F4E9',
  icon: '#A8A28E',
  tabIconDefault: '#A8A28E',
  tabIconSelected: '#D4A017',
} as const;

export const Colors = {
  light: Light,
  sepia: Sepia,
  dark: Dark,
} as const;

export function getThemeColors(scheme: 'light' | 'dark' | 'sepia') {
  switch (scheme) {
    case 'dark': return Colors.dark;
    case 'sepia': return Colors.sepia;
    default: return Colors.light;
  }
}

// ─── Glass Tokens ──────────────────────────────────────────────
export const Glass = {
  light: {
    background: 'rgba(251, 251, 246, 0.72)',
    backgroundDark: 'rgba(251, 251, 246, 0.60)',
    borderTop: 'rgba(255, 255, 255, 0.40)',
    borderBottom: 'rgba(0, 0, 0, 0.04)',
    blur: 24,
    blurHeavy: 40,
  },
  dark: {
    background: 'rgba(26, 26, 20, 0.72)',
    backgroundDark: 'rgba(26, 26, 20, 0.60)',
    borderTop: 'rgba(255, 255, 255, 0.08)',
    borderBottom: 'rgba(0, 0, 0, 0.20)',
    blur: 24,
    blurHeavy: 40,
  },
} as const;

// ─── Elevation & Depth ─────────────────────────────────────────
// No drop shadows — depth via translucency + blur + layering
export const Elevation = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
} as const;

// ─── Animation Timing ──────────────────────────────────────────
export const Timing = {
  micro: 150,
  fast: 200,
  normal: 300,
  slow: 400,
  quoteFadeIn: 800,
  quoteHold: 2500,
  quoteFadeOut: 600,
} as const;

// ─── Legacy export for backward-compat with existing tab code ───
// Maps to light/dark only (excludes sepia for simple consumers)
export const LegacyColors = {
  light: {
    text: Light.textPrimary,
    background: Light.background,
    tint: Light.tint,
    icon: Light.iconDefault,
    tabIconDefault: Light.iconDefault,
    tabIconSelected: Light.iconSelected,
  },
  dark: {
    text: Dark.textPrimary,
    background: Dark.background,
    tint: Dark.tint,
    icon: Dark.iconDefault,
    tabIconDefault: Dark.iconDefault,
    tabIconSelected: Dark.iconSelected,
  },
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: FontFamily.sans,
    serif: FontFamily.serif,
    sansItalic: FontFamily.sansItalic,
    rounded: FontFamily.sans,
    mono: 'ui-monospace',
  },
  default: {
    sans: FontFamily.sans,
    serif: FontFamily.serif,
    sansItalic: FontFamily.sansItalic,
    rounded: FontFamily.sans,
    mono: 'monospace',
  },
  web: {
    sans: "'Cabin', system-ui, sans-serif",
    serif: "'Ovo', Georgia, serif",
    sansItalic: "'Cabin', system-ui, sans-serif",
    rounded: "'Cabin', system-ui, sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
});
