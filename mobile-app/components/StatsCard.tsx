/**
 * StatsCard — Statistics display with icon
 * Shows savings stats as on the Home Dashboard wireframe:
 *  - ₹520 saved this month
 *  - 8.4 kg CO₂ reduced
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Card from './ui/Card';
import { palette, typography, spacing } from '../lib/theme';

interface StatsCardProps {
  icon: React.ReactNode;
  value: string;
  unit?: string;
  description: string;
}

export default function StatsCard({ icon, value, unit, description }: StatsCardProps) {
  return (
    <Card variant="flat" style={styles.card}>
      <View style={styles.iconContainer}>{icon}</View>
      <View style={styles.valueRow}>
        <Text style={styles.value}>{value}</Text>
        {unit && <Text style={styles.unit}>{unit}</Text>}
      </View>
      <Text style={styles.description}>{description}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    padding: spacing.lg,
  },
  iconContainer: {
    marginBottom: spacing.sm,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  value: {
    ...typography.headlineSm,
    color: palette.primary,
    fontWeight: '700',
  },
  unit: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
  },
  description: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: spacing.xs,
  },
});
