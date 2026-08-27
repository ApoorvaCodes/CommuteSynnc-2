/**
 * GradientBackground — Reusable dark gradient container
 *
 * Creates a beautiful deep navy → midnight gradient that serves
 * as the base background for all screens. Includes subtle
 * decorative elements for visual depth.
 */
import React from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface GradientBackgroundProps {
  children: React.ReactNode;
  style?: ViewStyle;
  /** Gradient intensity variant */
  variant?: 'default' | 'subtle' | 'vibrant';
}

const GRADIENT_PRESETS = {
  default: {
    colors: ['#070a12', '#0c1221', '#111b30', '#0f172a'] as const,
    locations: [0, 0.3, 0.7, 1] as const,
  },
  subtle: {
    colors: ['#080b14', '#0d1120', '#111827'] as const,
    locations: [0, 0.5, 1] as const,
  },
  vibrant: {
    colors: ['#070a12', '#0b1022', '#0f1a33', '#111d38'] as const,
    locations: [0, 0.3, 0.65, 1] as const,
  },
};

export default function GradientBackground({
  children,
  style,
  variant = 'default',
}: GradientBackgroundProps) {
  const preset = GRADIENT_PRESETS[variant];

  return (
    <LinearGradient
      colors={[...preset.colors]}
      locations={[...preset.locations]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.3, y: 1 }}
      style={[styles.gradient, style]}
    >
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
});
