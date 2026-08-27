/**
 * Chip — "Vibe" chip component
 *
 * Design System:
 *  "Small, low-contrast chips for student interests (e.g., 'Music', 'Quiet Trip')
 *   using surface-variant backgrounds."
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { palette, typography, radius, spacing } from '../../lib/theme';

interface ChipProps {
  label: string;
  icon?: React.ReactNode;
  selected?: boolean;
  onPress?: () => void;
  variant?: 'vibe' | 'status' | 'info';
  color?: string;
  style?: ViewStyle;
}

export default function Chip({
  label,
  icon,
  selected = false,
  onPress,
  variant = 'vibe',
  color,
  style,
}: ChipProps) {
  const chipStyle = getChipStyle(variant, selected, color);

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.7}
        style={[styles.base, chipStyle.container, style]}
      >
        {icon && <View style={styles.icon}>{icon}</View>}
        <Text style={[styles.text, chipStyle.text]}>{label}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.base, chipStyle.container, style]}>
      {icon && <View style={styles.icon}>{icon}</View>}
      <Text style={[styles.text, chipStyle.text]}>{label}</Text>
    </View>
  );
}

function getChipStyle(variant: string, selected: boolean, color?: string) {
  switch (variant) {
    case 'status':
      return {
        container: { backgroundColor: color ? `${color}20` : palette.surfaceVariant },
        text: { color: color ?? palette.onSurfaceVariant },
      };
    case 'info':
      return {
        container: { backgroundColor: palette.secondaryFixed },
        text: { color: palette.onSecondaryFixed },
      };
    default: // vibe
      return {
        container: {
          backgroundColor: selected ? palette.secondaryFixed : palette.surfaceVariant,
        },
        text: {
          color: selected ? palette.secondary : palette.onSurfaceVariant,
        },
      };
  }
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  icon: {
    marginRight: spacing.xs,
  },
  text: {
    ...typography.labelSm,
    fontWeight: '500',
  },
});
