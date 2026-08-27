/**
 * CommuteSync — Theme tokens
 * "The Scholastic Flow" design system
 *
 * Outfit font family — modern, geometric, minimalistic.
 * Pill shapes, ambient shadows, tonal layering, signature gradient.
 *
 * Note: On web, system fonts are used as fallback.
 * On native, Outfit is loaded via expo-font.
 */
import { TextStyle, ViewStyle, Platform } from 'react-native';
import palette from '../constants/Colors';

// Font family helper — Outfit on native, system sans-serif on web
const fontFamily = (weight: string) => {
  if (Platform.OS === 'web') {
    return 'Outfit, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  }
  return `Outfit_${weight}`;
};

// ── Typography Scale ──────────────────────────────────────
export const typography = {
  displayLg: {
    fontFamily: fontFamily('700Bold'),
    fontSize: 52,
    lineHeight: 60,
    letterSpacing: -1,
  } as TextStyle,
  displayMd: {
    fontFamily: fontFamily('700Bold'),
    fontSize: 42,
    lineHeight: 48,
    letterSpacing: -0.5,
  } as TextStyle,
  displaySm: {
    fontFamily: fontFamily('600SemiBold'),
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: -0.3,
  } as TextStyle,
  headlineLg: {
    fontFamily: fontFamily('700Bold'),
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.3,
  } as TextStyle,
  headlineMd: {
    fontFamily: fontFamily('600SemiBold'),
    fontSize: 26,
    lineHeight: 34,
    letterSpacing: -0.2,
  } as TextStyle,
  headlineSm: {
    fontFamily: fontFamily('600SemiBold'),
    fontSize: 22,
    lineHeight: 30,
  } as TextStyle,
  titleLg: {
    fontFamily: fontFamily('600SemiBold'),
    fontSize: 20,
    lineHeight: 28,
  } as TextStyle,
  titleMd: {
    fontFamily: fontFamily('500Medium'),
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0.1,
  } as TextStyle,
  titleSm: {
    fontFamily: fontFamily('500Medium'),
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.05,
  } as TextStyle,
  bodyLg: {
    fontFamily: fontFamily('400Regular'),
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0.15,
  } as TextStyle,
  bodyMd: {
    fontFamily: fontFamily('400Regular'),
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.2,
  } as TextStyle,
  bodySm: {
    fontFamily: fontFamily('400Regular'),
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.3,
  } as TextStyle,
  labelLg: {
    fontFamily: fontFamily('500Medium'),
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.1,
  } as TextStyle,
  labelMd: {
    fontFamily: fontFamily('500Medium'),
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
  } as TextStyle,
  labelSm: {
    fontFamily: fontFamily('500Medium'),
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.4,
  } as TextStyle,
};

// ── Spacing Scale (8pt grid, spacingScale: 2) ────────────
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  huge: 64,
};

// ── Radius (Roundness: ROUND_FULL) ──────────────────────
export const radius = {
  sm: 12,
  md: 24,
  lg: 32,
  xl: 48,
  full: 9999,
};

// ── Shadows (Ambient — 40–60px blur, 4–8% tinted) ──────
export const shadows = {
  ambient: {
    shadowColor: '#1b1c1c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 24,
    elevation: 4,
  } as ViewStyle,
  elevated: {
    shadowColor: '#1b1c1c',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 40,
    elevation: 8,
  } as ViewStyle,
  floating: {
    shadowColor: '#1b1c1c',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 60,
    elevation: 12,
  } as ViewStyle,
};

// ── Gradient (Signature CTA gradient) ───────────────────
export const gradients = {
  primaryCTA: {
    colors: ['#0051d5', '#316bf3'] as const,
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
};

// Re-export palette for convenience
export { palette };
