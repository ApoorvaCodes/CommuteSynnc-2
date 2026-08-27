/**
 * Input — Pill-shaped text input
 *
 * Design System Rules:
 *  - Soft, pill-shaped or high-radius containers
 *  - Use surface-container-highest for field background
 *  - Labels floating or placed above with 50% opacity
 */
import React, { useState } from 'react';
import { View, TextInput, Text, StyleSheet, ViewStyle, TextInputProps } from 'react-native';
import { palette, typography, radius, spacing } from '../../lib/theme';

interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  containerStyle?: ViewStyle;
}

export default function Input({ label, error, containerStyle, ...props }: InputProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, isFocused && styles.labelFocused]}>{label}</Text>
      <TextInput
        style={[
          styles.input,
          isFocused && styles.inputFocused,
          error && styles.inputError,
        ]}
        placeholderTextColor={palette.outline}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        {...props}
      />
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.labelMd,
    color: palette.onSurfaceVariant,
    opacity: 0.6,
    marginBottom: spacing.xs,
    marginLeft: spacing.lg,
  },
  labelFocused: {
    color: palette.secondary,
    opacity: 1,
  },
  input: {
    backgroundColor: palette.surfaceContainerHighest,
    borderRadius: radius.full,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md + 2,
    ...typography.bodyLg,
    color: palette.onSurface,
  },
  inputFocused: {
    backgroundColor: palette.surfaceContainerHigh,
  },
  inputError: {
    backgroundColor: palette.errorContainer,
  },
  errorText: {
    ...typography.labelSm,
    color: palette.error,
    marginTop: spacing.xs,
    marginLeft: spacing.lg,
  },
});
