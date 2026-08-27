/**
 * CO2 Summary Card — surfaced on ride completion (ADR-14).
 *
 * Renders the per-person grams saved for this ride, alongside a simple visual
 * comparison to a solo drive of the same distance.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { palette, typography, spacing, radius, shadows } from '../lib/theme';

interface Props {
  co2SavedGrams: number;
  distanceKm: number;
  occupancy: number;
  fuelType?: string | null;
}

export default function Co2SummaryCard({ co2SavedGrams, distanceKm, occupancy, fuelType }: Props) {
  const kg = (co2SavedGrams / 1000).toFixed(2);
  const trees = (co2SavedGrams / 21000).toFixed(2); // 1 mature tree absorbs ~21 kg/yr
  return (
    <View style={styles.outer}>
      <LinearGradient
        colors={['#10b981', '#34d399', '#6ee7b7']}
        style={styles.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.headerRow}>
          <View style={styles.iconWrap}>
            <Ionicons name="leaf" size={22} color="#065f46" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headline}>You saved {kg} kg of CO₂</Text>
            <Text style={styles.subhead}>compared to driving solo</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <Stat label="Distance" value={`${distanceKm.toFixed(1)} km`} />
          <Stat label="Riders" value={String(occupancy)} />
          {fuelType ? <Stat label="Fuel" value={fuelType.toLowerCase()} /> : null}
        </View>

        <View style={styles.equivBadge}>
          <Ionicons name="flower-outline" size={16} color="#065f46" />
          <Text style={styles.equivText}>≈ {trees} tree-years of absorption</Text>
        </View>
      </LinearGradient>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderRadius: radius.md,
    overflow: 'hidden',
    ...shadows.elevated,
  },
  gradient: {
    padding: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headline: {
    ...typography.titleLg,
    color: '#053b29',
    fontWeight: '800',
  },
  subhead: {
    ...typography.bodySm,
    color: '#065f46',
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  stat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.35)',
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'flex-start',
  },
  statValue: {
    ...typography.titleSm,
    color: '#053b29',
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  statLabel: {
    ...typography.labelSm,
    color: '#065f46',
    marginTop: 2,
  },
  equivBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.4)',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  equivText: {
    ...typography.labelMd,
    color: '#053b29',
    fontWeight: '700',
  },
});
