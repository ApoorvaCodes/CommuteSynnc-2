/**
 * Ride History screen — paginated list of completed rides with totals.
 *
 * Pulls /api/rides?cursor= for an infinite-scroll list. Uses RideExt to surface
 * co2SavedGPerPerson and distanceKm on each row. Tapping a row routes to
 * /ride/[id] for the per-ride detail.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';

import Card from '../components/ui/Card';
import Chip from '../components/ui/Chip';
import { palette, typography, spacing, radius, shadows } from '../lib/theme';
import type { RideExt } from '../lib/types';
import * as rideService from '../services/rides';

export default function RideHistoryScreen() {
  const router = useRouter();

  const [items, setItems] = useState<RideExt[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadPage = useCallback(
    async (reset = false) => {
      if (loading) return;
      setLoading(true);
      try {
        const page = await rideService.getRides(reset ? undefined : cursor ?? undefined, 20);
        setItems((prev) => (reset ? page.items : [...prev, ...page.items]));
        setCursor(page.nextCursor);
        setHasMore(!!page.nextCursor);
      } finally {
        setLoading(false);
      }
    },
    [loading, cursor],
  );

  useEffect(() => {
    void loadPage(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onRefresh = async () => {
    setRefreshing(true);
    setCursor(null);
    setHasMore(true);
    await loadPage(true);
    setRefreshing(false);
  };

  // Aggregate totals.
  const totals = items.reduce(
    (acc, r) => {
      if (r.status === 'COMPLETED') {
        acc.rides += 1;
        acc.distance += r.distanceKm ?? 0;
        acc.co2g += r.co2SavedGPerPerson ?? 0;
      }
      return acc;
    },
    { rides: 0, distance: 0, co2g: 0 },
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.secondary} />
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (hasMore && !loading) void loadPage(false);
        }}
        ListHeaderComponent={
          <>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={22} color={palette.onSurface} />
            </TouchableOpacity>

            <Text style={styles.title}>Ride History</Text>
            <Text style={styles.subtitle}>
              Every completed ride and the impact you've made.
            </Text>

            {/* Totals */}
            <View style={styles.totalsCard}>
              <LinearGradient
                colors={['#0051d5', '#316bf3', '#6366f1']}
                style={styles.totalsGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.totalsRow}>
                  <View style={styles.totalsBlock}>
                    <Text style={styles.totalsValue}>{totals.rides}</Text>
                    <Text style={styles.totalsLabel}>Rides</Text>
                  </View>
                  <View style={styles.totalsDivider} />
                  <View style={styles.totalsBlock}>
                    <Text style={styles.totalsValue}>
                      {totals.distance.toFixed(1)}
                      <Text style={styles.totalsUnit}> km</Text>
                    </Text>
                    <Text style={styles.totalsLabel}>Distance</Text>
                  </View>
                  <View style={styles.totalsDivider} />
                  <View style={styles.totalsBlock}>
                    <Text style={styles.totalsValue}>
                      {(totals.co2g / 1000).toFixed(2)}
                      <Text style={styles.totalsUnit}> kg</Text>
                    </Text>
                    <Text style={styles.totalsLabel}>CO₂ saved</Text>
                  </View>
                </View>
              </LinearGradient>
            </View>
          </>
        }
        renderItem={({ item }) => <RideRow ride={item} onPress={() => router.push(`/ride/${item.id}`)} />}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyState}>
              <Ionicons name="car-outline" size={36} color={palette.outline} />
              <Text style={styles.emptyTitle}>No rides yet</Text>
              <Text style={styles.emptySubtitle}>
                Confirm a match and complete your first commute to see it here.
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          loading && items.length > 0 ? (
            <Text style={styles.footerHint}>Loading more…</Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

function RideRow({ ride, onPress }: { ride: RideExt; onPress: () => void }) {
  const completed = ride.status === 'COMPLETED';
  const date = ride.completedAt ?? ride.startedAt ?? ride.createdAt;
  const formatted = new Date(date).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
      <Card variant="elevated" style={styles.rideCard}>
        <View style={styles.rideHeader}>
          <View style={styles.rideIcon}>
            <Ionicons
              name={completed ? 'checkmark-circle' : 'time-outline'}
              size={20}
              color={completed ? palette.tertiary : palette.outline}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rideRoute}>
              {ride.originAddress ?? '—'} → {ride.destinationAddress ?? '—'}
            </Text>
            <Text style={styles.rideDate}>{formatted}</Text>
          </View>
          <Chip
            label={ride.status}
            variant="status"
            color={completed ? palette.tertiary : palette.outline}
          />
        </View>

        {completed && (
          <View style={styles.rideStats}>
            <View style={styles.rideStat}>
              <Ionicons name="navigate-outline" size={14} color={palette.onSurfaceVariant} />
              <Text style={styles.rideStatValue}>
                {(ride.distanceKm ?? 0).toFixed(1)} km
              </Text>
            </View>
            <View style={styles.rideStat}>
              <Ionicons name="people-outline" size={14} color={palette.onSurfaceVariant} />
              <Text style={styles.rideStatValue}>{ride.occupancy ?? '—'} riders</Text>
            </View>
            <View style={styles.rideStat}>
              <Ionicons name="leaf-outline" size={14} color={palette.tertiary} />
              <Text style={[styles.rideStatValue, { color: palette.tertiary }]}>
                {((ride.co2SavedGPerPerson ?? 0) / 1000).toFixed(2)} kg CO₂
              </Text>
            </View>
          </View>
        )}
      </Card>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  listContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },

  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.headlineLg,
    color: palette.primary,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.xl,
  },

  totalsCard: {
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.xl,
    ...shadows.elevated,
  },
  totalsGradient: { padding: spacing.lg },
  totalsRow: { flexDirection: 'row', alignItems: 'center' },
  totalsBlock: { flex: 1, alignItems: 'center' },
  totalsValue: { fontSize: 22, fontWeight: '800', color: '#fff' },
  totalsUnit: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  totalsLabel: {
    ...typography.labelSm,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  totalsDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },

  rideCard: { marginBottom: spacing.md },
  rideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rideIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rideRoute: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
  },
  rideDate: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: 2,
  },
  rideStats: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
    paddingLeft: 52,
  },
  rideStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rideStatValue: {
    ...typography.labelMd,
    color: palette.onSurfaceVariant,
    fontWeight: '600',
  },

  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    marginTop: spacing.md,
  },
  emptySubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  footerHint: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
});
