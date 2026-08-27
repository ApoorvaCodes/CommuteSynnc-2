/**
 * CommuteSync — BMS Horizon Design System Colors (Dark Mode)
 * "The Scholastic Flow" — design tokens
 *
 * Rules:
 * - Never use pure #000000 for backgrounds. Use deep navy/slate.
 * - No 1px borders for sectioning. Use tonal shifts only.
 * - Shadows: subtle glows with brand color tinting.
 * - CTA gradient: secondary → secondaryContainer at 135°.
 */

const palette = {
  // ── Surfaces (Dark) ──────────────────────────────────
  background: '#080b14',
  surface: '#0d1120',
  surfaceBright: '#171d2e',
  surfaceContainerLowest: '#0a0e1a',
  surfaceContainerLow: '#111827',
  surfaceContainer: '#151c2d',
  surfaceContainerHigh: '#1a2236',
  surfaceContainerHighest: '#1f2940',
  surfaceDim: '#0d1120',
  surfaceVariant: '#1e2740',
  surfaceTint: '#8892ab',

  // ── Primary ───────────────────────────────────────────
  primary: '#e2e8f0',
  primaryContainer: '#1e293b',
  primaryFixed: '#dae2fd',
  primaryFixedDim: '#bec6e0',

  // ── Secondary (Accent Blue) ───────────────────────────
  secondary: '#3b82f6',
  secondaryContainer: '#1d4ed8',
  secondaryFixed: '#1e3a5f',
  secondaryFixedDim: '#60a5fa',

  // ── Tertiary (Campus Green) ───────────────────────────
  tertiary: '#34d399',
  tertiaryContainer: '#064e3b',
  tertiaryFixed: '#065f46',
  tertiaryFixedDim: '#6ee7b7',

  // ── On-colors (text on dark surfaces) ─────────────────
  onBackground: '#e2e8f0',
  onSurface: '#e2e8f0',
  onSurfaceVariant: '#94a3b8',
  onPrimary: '#0f172a',
  onPrimaryContainer: '#94a3b8',
  onPrimaryFixed: '#e2e8f0',
  onPrimaryFixedVariant: '#94a3b8',
  onSecondary: '#ffffff',
  onSecondaryContainer: '#bfdbfe',
  onSecondaryFixed: '#93c5fd',
  onSecondaryFixedVariant: '#60a5fa',
  onTertiary: '#ffffff',
  onTertiaryContainer: '#6ee7b7',
  onTertiaryFixed: '#a7f3d0',
  onTertiaryFixedVariant: '#34d399',

  // ── Error ─────────────────────────────────────────────
  error: '#f87171',
  errorContainer: '#450a0a',
  onError: '#ffffff',
  onErrorContainer: '#fca5a5',

  // ── Outline ───────────────────────────────────────────
  outline: '#475569',
  outlineVariant: '#334155',

  // ── Inverse ───────────────────────────────────────────
  inverseSurface: '#e2e8f0',
  inverseOnSurface: '#0f172a',
  inversePrimary: '#1e40af',

  // ── Overrides (brand-specific) ────────────────────────
  overridePrimary: '#e2e8f0',
  overrideSecondary: '#3b82f6',
  overrideTertiary: '#34d399',
  overrideNeutral: '#94a3b8',
};

export default palette;
