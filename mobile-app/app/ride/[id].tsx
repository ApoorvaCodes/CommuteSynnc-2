/**
 * Ride Detail screen — wired to backend RideExt shape.
 *
 * Lifecycle:
 *   - SCHEDULED  -> driver taps "Start Ride" -> POST /rides/{id}/start (status -> ACTIVE)
 *   - ACTIVE     -> Socket.IO `ride:status` + `location:update` keep both sides in sync.
 *                   Driver taps "End Ride" -> distance + occupancy form -> POST /complete
 *                   -> response carries co2SavedGPerPerson -> Co2SummaryCard + RatingModal.
 *   - COMPLETED  -> show CO2 card + rate CTA + report CTA.
 *   - CANCELLED  -> show CANCELLED status.
 *
 * Both parties join `ride:{id}` Socket.IO room on mount; leave on unmount.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import Card from '../../components/ui/Card';
import Chip from '../../components/ui/Chip';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Co2SummaryCard from '../../components/Co2SummaryCard';
import RatingModal from '../../components/RatingModal';
import { useAuthStore } from '../../store/authStore';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';
import type { RideExt } from '../../lib/types';
import * as rideService from '../../services/rides';
import {
  joinRide,
  leaveRide,
  onLocationUpdate,
  onRideStatusChanged,
  onRideSnapshot,
} from '../../services/socketClient';

interface LiveLocation {
  lat: number;
  lng: number;
  sequence: number;
  recordedAt: string;
}

export default function RideDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuthStore();

  const [ride, setRide] = useState<RideExt | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [showCompleteForm, setShowCompleteForm] = useState(false);
  const [distanceKm, setDistanceKm] = useState('');
  const [occupancy, setOccupancy] = useState('2');
  const [showRating, setShowRating] = useState(false);
  const [liveLocation, setLiveLocation] = useState<LiveLocation | null>(null);

  const isDriver = !!ride && !!user && ride.driverUserId === user.id;

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await rideService.getRide(id);
        if (!mounted) return;
        setRide(data);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    void joinRide(id);

    const offStatus = onRideStatusChanged((d) => {
      if (d.rideId !== id) return;
      setRide((prev) => (prev ? { ...prev, status: d.status as any, version: d.version } : prev));
    });
    const offLoc = onLocationUpdate((d) => {
      if (d.rideId !== id) return;
      setLiveLocation({ lat: d.lat, lng: d.lng, sequence: d.sequence, recordedAt: d.recordedAt });
    });
    const offSnap = onRideSnapshot((d) => {
      if (d.rideId !== id) return;
      setRide((prev) => (prev ? { ...prev, status: d.status as any, version: d.version } : prev));
    });

    return () => {
      mounted = false;
      void leaveRide(id);
      offStatus();
      offLoc();
      offSnap();
    };
  }, [id]);

  const refreshRide = async () => {
    const data = await rideService.getRide(id);
    setRide(data);
  };

  const handleStart = async () => {
    if (!ride) return;
    setActing(true);
    try {
      const updated = await rideService.startRide(ride.id);
      setRide(updated);
    } catch (err: any) {
      const msg = err?.message ?? 'Failed to start ride';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Start failed', msg);
    } finally {
      setActing(false);
    }
  };

  const handleComplete = async () => {
    if (!ride) return;
    const distance = parseFloat(distanceKm);
    const occ = parseInt(occupancy, 10);
    if (!Number.isFinite(distance) || distance <= 0) {
      Alert.alert('Invalid distance', 'Enter a positive distance in km.');
      return;
    }
    if (!Number.isFinite(occ) || occ < 1 || occ > 8) {
      Alert.alert('Invalid occupancy', 'Riders must be between 1 and 8.');
      return;
    }
    setActing(true);
    try {
      const updated = await rideService.completeRide(ride.id, {
        distanceKm: distance,
        occupancy: occ,
      });
      setRide(updated);
      setShowCompleteForm(false);
      setShowRating(true);
    } catch (err: any) {
      const msg = err?.message ?? 'Failed to complete ride';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Complete failed', msg);
    } finally {
      setActing(false);
    }
  };

  const handleCancel = () => {
    const doCancel = async () => {
      if (!ride) return;
      try {
        const updated = await rideService.cancelRide(ride.id);
        setRide(updated);
      } catch (err: any) {
        Alert.alert('Cancel failed', err?.message ?? 'Try again.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Cancel this ride?')) void doCancel();
    } else {
      Alert.alert('Cancel ride', 'Are you sure you want to cancel?', [
        { text: 'No', style: 'cancel' },
        { text: 'Cancel ride', style: 'destructive', onPress: doCancel },
      ]);
    }
  };

  const statusColor = useMemo(() => {
    if (!ride) return palette.outline;
    switch (ride.status) {
      case 'ACTIVE':
        return palette.tertiary;
      case 'COMPLETED':
        return palette.secondary;
      case 'CANCELLED':
        return palette.error;
      default:
        return palette.secondary;
    }
  }, [ride?.status]);

  if (loading || !ride) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loader}>
          <Text style={styles.loadingText}>Loading ride…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const completed = ride.status === 'COMPLETED';

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={palette.onSurface} />
        </TouchableOpacity>

        <Text style={styles.title}>Ride Details</Text>
        <View style={styles.statusRow}>
          <Chip label={ride.status} variant="status" color={statusColor} />
          <Text style={styles.versionTag}>v{ride.version}</Text>
        </View>

        {/* CO2 card on completion */}
        {completed && ride.co2SavedGPerPerson != null && (
          <View style={{ marginBottom: spacing.lg }}>
            <Co2SummaryCard
              co2SavedGrams={ride.co2SavedGPerPerson}
              distanceKm={ride.distanceKm ?? 0}
              occupancy={ride.occupancy ?? 0}
              fuelType={ride.fuelType ?? null}
            />
          </View>
        )}

        {/* Live tracking — ACTIVE only */}
        {ride.status === 'ACTIVE' && (
          <Card variant="elevated" style={styles.liveCard}>
            <View style={styles.liveHeader}>
              <View style={styles.livePulse} />
              <Text style={styles.liveTitle}>Live tracking</Text>
            </View>
            {liveLocation ? (
              <Text style={styles.liveBody}>
                Last ping at {new Date(liveLocation.recordedAt).toLocaleTimeString()} ·{' '}
                {liveLocation.lat.toFixed(4)}, {liveLocation.lng.toFixed(4)}
              </Text>
            ) : (
              <Text style={styles.liveBody}>
                Waiting for the driver's first location ping…
              </Text>
            )}
          </Card>
        )}

        {/* Route */}
        <Card variant="elevated" style={styles.routeCard}>
          <View style={styles.stopBlock}>
            <View style={[styles.stopDot, { backgroundColor: palette.secondary }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.stopLabel}>Pickup</Text>
              <Text style={styles.stopName}>{ride.originAddress ?? 'Pickup location'}</Text>
            </View>
          </View>
          <View style={styles.routeLine} />
          <View style={styles.stopBlock}>
            <View style={[styles.stopDot, { backgroundColor: palette.tertiary }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.stopLabel}>Destination</Text>
              <Text style={styles.stopName}>{ride.destinationAddress ?? 'Destination'}</Text>
            </View>
          </View>
        </Card>

        {/* Role + counterparty */}
        <Card variant="elevated" style={styles.driverCard}>
          <Text style={styles.sectionLabel}>Your role</Text>
          <View style={styles.roleRow}>
            <View style={styles.roleAvatar}>
              <Ionicons
                name={isDriver ? 'car-sport' : 'person'}
                size={22}
                color={palette.primaryFixedDim}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.driverName}>{isDriver ? 'Driver' : 'Rider'}</Text>
              <Text style={styles.driverDept}>
                Other party ID: {(isDriver ? ride.riderUserId : ride.driverUserId).slice(0, 8)}…
              </Text>
            </View>
            <Chip label={isDriver ? 'You drive' : 'You ride'} variant="vibe" />
          </View>
        </Card>

        {/* Timestamps */}
        {(ride.startedAt || ride.completedAt) && (
          <Card variant="flat" style={styles.timeCard}>
            {ride.startedAt && (
              <View style={styles.timeRow}>
                <Ionicons name="play-circle-outline" size={18} color={palette.secondary} />
                <Text style={styles.timeText}>
                  Started {new Date(ride.startedAt).toLocaleString()}
                </Text>
              </View>
            )}
            {ride.completedAt && (
              <View style={styles.timeRow}>
                <Ionicons name="flag-outline" size={18} color={palette.tertiary} />
                <Text style={styles.timeText}>
                  Completed {new Date(ride.completedAt).toLocaleString()}
                </Text>
              </View>
            )}
          </Card>
        )}

        {/* Driver actions */}
        {isDriver && ride.status === 'SCHEDULED' && (
          <Button
            title="Start Ride"
            variant="primary"
            onPress={handleStart}
            loading={acting}
            fullWidth
            icon={<Ionicons name="play" size={18} color="#fff" />}
            style={{ marginTop: spacing.lg }}
          />
        )}

        {isDriver && ride.status === 'ACTIVE' && !showCompleteForm && (
          <Button
            title="End Ride"
            variant="primary"
            onPress={() => setShowCompleteForm(true)}
            fullWidth
            icon={<Ionicons name="checkmark-done" size={18} color="#fff" />}
            style={{ marginTop: spacing.lg }}
          />
        )}

        {isDriver && showCompleteForm && (
          <Card variant="elevated" style={styles.completeForm}>
            <Text style={styles.formTitle}>Wrap up the ride</Text>
            <Text style={styles.formHint}>
              Tell us how far we went and how many people rode along — we use this to
              calculate the CO₂ you saved.
            </Text>
            <Input
              label="Distance (km)"
              placeholder="20"
              value={distanceKm}
              onChangeText={(t) => setDistanceKm(t.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
            />
            <Input
              label="Total occupancy (incl. driver)"
              placeholder="3"
              value={occupancy}
              onChangeText={(t) => setOccupancy(t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              maxLength={1}
            />
            <View style={styles.formActions}>
              <TouchableOpacity
                onPress={() => setShowCompleteForm(false)}
                style={styles.cancelFormBtn}
              >
                <Text style={styles.cancelFormText}>Cancel</Text>
              </TouchableOpacity>
              <Button
                title="Submit"
                variant="primary"
                onPress={handleComplete}
                loading={acting}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        )}

        {/* Rate / Report — completed rides */}
        {completed && (
          <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
            <Button
              title="Rate this ride"
              variant="primary"
              onPress={() => setShowRating(true)}
              fullWidth
              icon={<Ionicons name="star-outline" size={18} color="#fff" />}
            />
            <Button
              title="Report a concern"
              variant="secondary"
              onPress={() => router.push(`/report-user/${ride.id}`)}
              fullWidth
              icon={<Ionicons name="flag-outline" size={18} color={palette.onSurface} />}
            />
          </View>
        )}

        {/* Cancel — pre-active states */}
        {(ride.status === 'SCHEDULED' || ride.status === 'ACTIVE') && (
          <Button
            title="Cancel Ride"
            variant="danger"
            onPress={handleCancel}
            fullWidth
            icon={<Ionicons name="close-circle-outline" size={18} color={palette.error} />}
            style={{ marginTop: spacing.xl }}
          />
        )}

        <View style={{ height: spacing.xxxl }} />
      </ScrollView>

      <RatingModal
        visible={showRating}
        rideId={ride.id}
        otherUserName={isDriver ? 'your rider' : 'your driver'}
        onClose={() => setShowRating(false)}
        onSubmitted={refreshRide}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { ...typography.bodyLg, color: palette.onSurfaceVariant },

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
    marginBottom: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  versionTag: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
  },

  liveCard: {
    marginBottom: spacing.lg,
    backgroundColor: palette.secondaryFixed,
  },
  liveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4,
  },
  livePulse: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: palette.tertiary,
  },
  liveTitle: {
    ...typography.titleSm,
    color: palette.secondary,
    fontWeight: '700',
  },
  liveBody: {
    ...typography.bodySm,
    color: palette.onSurface,
  },

  routeCard: { marginBottom: spacing.lg },
  stopBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  stopDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginTop: 4,
  },
  stopLabel: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    opacity: 0.6,
  },
  stopName: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '600',
  },
  routeLine: {
    width: 2,
    height: 28,
    backgroundColor: palette.surfaceContainerHigh,
    marginLeft: 6,
    marginVertical: spacing.xs,
  },

  driverCard: { marginBottom: spacing.lg },
  sectionLabel: {
    ...typography.labelLg,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.md,
  },
  roleRow: { flexDirection: 'row', alignItems: 'center' },
  roleAvatar: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: palette.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverName: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '600',
    marginLeft: spacing.md,
  },
  driverDept: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginLeft: spacing.md,
  },

  timeCard: {
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  timeText: {
    ...typography.bodyMd,
    color: palette.onSurface,
  },

  completeForm: {
    marginTop: spacing.lg,
  },
  formTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  formHint: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.md,
  },
  formActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelFormBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelFormText: {
    ...typography.labelLg,
    color: palette.onSurface,
    fontWeight: '600',
  },
});
