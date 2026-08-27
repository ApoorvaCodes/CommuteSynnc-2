/**
 * Card — Tonal layered card component
 *
 * Design System Rules:
 *  - 24px radius (rounded-md per design system)
 *  - No 1px borders — use tonal shifts only
 *  - Ambient shadows (40–60px blur, 4–8% opacity)
 *  - Use surface-container-lowest (#ffffff) on surface-container-low sections
 */
import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { palette, radius, spacing, shadows } from '../../lib/theme';

interface CardProps {
  children: React.ReactNode;
  variant?: 'elevated' | 'flat' | 'outlined';
  style?: ViewStyle;
}

export default function Card({ children, variant = 'elevated', style }: CardProps) {
  return (
    <View
      style={[
        styles.base,
        variant === 'elevated' && styles.elevated,
        variant === 'flat' && styles.flat,
        variant === 'outlined' && styles.outlined,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    padding: spacing.xl,
  },
  elevated: {
    backgroundColor: palette.surfaceContainerLowest,
    ...shadows.ambient,
  },
  flat: {
    backgroundColor: palette.surfaceContainerLow,
  },
  outlined: {
    backgroundColor: palette.surfaceContainerLowest,
    // Ghost border per design system: outline-variant at 15% opacity
    borderWidth: 1,
    borderColor: 'rgba(198, 198, 205, 0.15)',
  },
});
