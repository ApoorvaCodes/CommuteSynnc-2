/**
 * Instant Booking Screen — "Book Now" flow (v2 — V2-1)
 *
 * Full-screen modal flow:
 *  1. Enter destination (+ optional stop) using LocationSearchInput
 *  2. Confirm booking (auto-populates current date/time)
 *  3. Searching state with 5-min countdown timer
 *  4. Match found → show match details
 *  5. Expired → "No matches found" with retry
 *
 * Design:
 *  - Gradient CTA matching app design system
 *  - Circular countdown ring animation
 *  - Uses existing LocationSearchInput component
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import LocationSearchInput from '../components/ui/LocationSearchInput';
import Button from '../components/ui/Button';
import Chip from '../components/ui/Chip';
import Card from '../components/ui/Card';
import { useInstantBookingStore } from '../store/instantBookingStore';
import { palette, typography, spacing, radius, shadows } from '../lib/theme';
import type { Location } from '../lib/types';

export default function InstantBookingScreen() {
  const router = useRouter();
  const {
    activeBooking,
    timeRemaining,
    isLoading,
    error,
    createBooking,
    cancelBooking,
    tick,
    clearError,
    reset,
  } = useInstantBookingStore();

  const [pickup, setPickup] = useState<Location | undefined>();
  const [destination, setDestination] = useState<Location | undefined>();
  const [stop, setStop] = useState<Location | undefined>();
  const [showStop, setShowStop] = useState(false);
  const [step, setStep] = useState<'input' | 'searching'>('input');

  const pulseAnim = useRef(new Animated.Value(0.8)).current;

  // Countdown timer
  useEffect(() => {
    if (step !== 'searching' || !activeBooking) return;
    if (activeBooking.status === 'EXPIRED' || activeBooking.status === 'CANCELLED') return;

    const interval = setInterval(() => {
      tick();
    }, 1000);

    return () => clearInterval(interval);
  }, [step, activeBooking?.status]);

  // Pulse animation during search
  useEffect(() => {
    if (step !== 'searching' || activeBooking?.status !== 'SEARCHING') return;

    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.8,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [step, activeBooking?.status]);

  const handleBook = async () => {
    if (!destination || !pickup) return;
    await createBooking(destination, pickup, stop);
    setStep('searching');
  };

  const handleCancel = async () => {
    await cancelBooking();
    setStep('input');
  };

  const handleRetry = () => {
    reset();
    setStep('input');
  };

  const handleClose = () => {
    reset();
    router.back();
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color={palette.onSurface} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Book Now</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {step === 'input' && (
          <View>
            {/* Hero */}
            <View style={styles.heroSection}>
              <View style={styles.heroIcon}>
                <LinearGradient
                  colors={['#0051d5', '#316bf3']}
                  style={styles.heroIconGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name="flash" size={28} color="#fff" />
                </LinearGradient>
              </View>
              <Text style={styles.heroTitle}>Find a ride{'\n'}instantly</Text>
              <Text style={styles.heroSubtitle}>
                Enter your destination and we'll match you with a nearby driver heading the same way
              </Text>
            </View>

            {/* Pickup Location */}
            <LocationSearchInput
              label="Where are you now?"
              placeholder="Search pickup location..."
              value={pickup}
              onSelect={setPickup}
              icon="navigate"
              iconColor={palette.secondary}
            />

            <View style={styles.connectorLine} />

            {/* Destination Input */}
            <LocationSearchInput
              label="Where are you going?"
              placeholder="Search destination..."
              value={destination}
              onSelect={setDestination}
              icon="flag"
              iconColor={palette.tertiary}
            />

            {/* Optional Stop */}
            {!showStop ? (
              <TouchableOpacity
                onPress={() => setShowStop(true)}
                style={styles.addStopBtn}
              >
                <Ionicons name="add-circle-outline" size={18} color={palette.secondary} />
                <Text style={styles.addStopText}>Add a stop (optional)</Text>
              </TouchableOpacity>
            ) : (
              <View>
                <View style={styles.stopHeader}>
                  <Text style={styles.fieldLabel}>Stop (Optional)</Text>
                  <TouchableOpacity onPress={() => { setShowStop(false); setStop(undefined); }}>
                    <Ionicons name="close-circle" size={18} color={palette.error} />
                  </TouchableOpacity>
                </View>
                <LocationSearchInput
                  label=""
                  placeholder="Search stop location..."
                  value={stop}
                  onSelect={setStop}
                  icon="location"
                  iconColor={palette.onSurfaceVariant}
                />
              </View>
            )}

            {/* Info Note */}
            <View style={styles.infoNote}>
              <Ionicons name="information-circle-outline" size={16} color={palette.onSurfaceVariant} />
              <Text style={styles.infoNoteText}>
                Booking expires in 5 minutes if no driver accepts. Same pricing as scheduled rides.
              </Text>
            </View>

            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={palette.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Book CTA */}
            <Button
              title="Find a Ride"
              onPress={handleBook}
              variant="primary"
              loading={isLoading}
              disabled={!destination || !pickup}
              fullWidth
              icon={<Ionicons name="search" size={18} color="#fff" />}
            />
          </View>
        )}

        {step === 'searching' && activeBooking && (
          <View style={styles.searchingSection}>
            {/* Searching State */}
            {activeBooking.status === 'SEARCHING' && (
              <View style={styles.searchingContent}>
                <Animated.View style={[styles.searchPulse, { transform: [{ scale: pulseAnim }] }]}>
                  <LinearGradient
                    colors={['#0051d5', '#316bf3']}
                    style={styles.searchPulseInner}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    <Ionicons name="car-sport-outline" size={36} color="#fff" />
                  </LinearGradient>
                </Animated.View>

                <Text style={styles.searchingTitle}>Looking for a ride...</Text>
                <Text style={styles.searchingSubtitle}>
                  Matching you with nearby drivers heading to {activeBooking.destination.shortName}
                </Text>

                {/* Countdown */}
                <View style={styles.countdownContainer}>
                  <Text style={styles.countdownValue}>{formatTime(timeRemaining)}</Text>
                  <Text style={styles.countdownLabel}>remaining</Text>
                </View>

                {/* Route summary */}
                <Card variant="flat" style={styles.routeSummary}>
                  <View style={styles.routeSummaryRow}>
                    <View style={[styles.routeSummaryDot, { backgroundColor: palette.secondary }]} />
                    <Text style={styles.routeSummaryText}>{activeBooking.pickup.shortName}</Text>
                  </View>
                  <View style={styles.routeSummaryConnector} />
                  {activeBooking.stop && (
                    <>
                      <View style={styles.routeSummaryRow}>
                        <View style={[styles.routeSummaryDot, { backgroundColor: palette.onSurfaceVariant }]} />
                        <Text style={styles.routeSummaryText}>{activeBooking.stop.shortName}</Text>
                      </View>
                      <View style={styles.routeSummaryConnector} />
                    </>
                  )}
                  <View style={styles.routeSummaryRow}>
                    <View style={[styles.routeSummaryDot, { backgroundColor: palette.tertiary }]} />
                    <Text style={styles.routeSummaryText}>{activeBooking.destination.shortName}</Text>
                  </View>
                </Card>

                <Button
                  title="Cancel"
                  variant="secondary"
                  onPress={handleCancel}
                  fullWidth
                />
              </View>
            )}

            {/* Match Found! */}
            {activeBooking.status === 'MATCHED' && (
              <View style={styles.matchFoundContent}>
                <View style={styles.matchFoundIcon}>
                  <Ionicons name="checkmark-circle" size={56} color={palette.tertiary} />
                </View>
                <Text style={styles.matchFoundTitle}>Match Found! 🎉</Text>
                <Text style={styles.matchFoundSubtitle}>
                  A driver heading to {activeBooking.destination.shortName} is available
                </Text>
                <Button
                  title="View Ride Details"
                  variant="primary"
                  onPress={() => router.push('/ride/ride-001')}
                  fullWidth
                  icon={<Ionicons name="arrow-forward" size={18} color="#fff" />}
                />
              </View>
            )}

            {/* Expired */}
            {activeBooking.status === 'EXPIRED' && (
              <View style={styles.expiredContent}>
                <View style={styles.expiredIcon}>
                  <Ionicons name="time-outline" size={56} color={palette.outline} />
                </View>
                <Text style={styles.expiredTitle}>No matches found</Text>
                <Text style={styles.expiredSubtitle}>
                  No drivers heading your way were available. Try again or schedule a ride for later.
                </Text>
                <View style={styles.expiredActions}>
                  <Button
                    title="Try Again"
                    variant="primary"
                    onPress={handleRetry}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Schedule Instead"
                    variant="secondary"
                    onPress={() => { reset(); router.push('/(tabs)/schedule'); }}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            )}

            {/* Cancelled */}
            {activeBooking.status === 'CANCELLED' && (
              <View style={styles.expiredContent}>
                <View style={styles.expiredIcon}>
                  <Ionicons name="close-circle-outline" size={56} color={palette.error} />
                </View>
                <Text style={styles.expiredTitle}>Booking Cancelled</Text>
                <Button
                  title="Book Again"
                  variant="primary"
                  onPress={handleRetry}
                  fullWidth
                />
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  // Hero
  heroSection: {
    alignItems: 'center',
    marginBottom: spacing.xxl,
    paddingTop: spacing.xl,
  },
  heroIcon: {
    marginBottom: spacing.lg,
  },
  heroIconGradient: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0051d5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: palette.primary,
    textAlign: 'center',
    lineHeight: 38,
    letterSpacing: -0.5,
    marginBottom: spacing.sm,
  },
  heroSubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
    lineHeight: 22,
  },
  // Pickup → Destination connector
  connectorLine: {
    width: 2,
    height: 18,
    backgroundColor: palette.surfaceContainerHigh,
    marginLeft: spacing.xs + 4,
    marginVertical: spacing.xs,
    marginBottom: spacing.lg,
  },
  // Add stop
  addStopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
  },
  addStopText: {
    ...typography.bodyMd,
    color: palette.secondary,
    fontWeight: '500',
  },
  stopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  fieldLabel: {
    ...typography.labelMd,
    color: palette.onSurfaceVariant,
    opacity: 0.6,
  },
  // Info note
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  infoNoteText: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    flex: 1,
    lineHeight: 20,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.errorContainer,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    marginBottom: spacing.lg,
  },
  errorText: {
    ...typography.bodySm,
    color: palette.onErrorContainer,
    flex: 1,
  },
  // Searching
  searchingSection: {
    flex: 1,
    paddingTop: spacing.xxxl,
  },
  searchingContent: {
    alignItems: 'center',
  },
  searchPulse: {
    marginBottom: spacing.xxl,
  },
  searchPulseInner: {
    width: 96,
    height: 96,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0051d5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 12,
  },
  searchingTitle: {
    ...typography.titleLg,
    color: palette.primary,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  searchingSubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.xxl,
    lineHeight: 22,
  },
  // Countdown
  countdownContainer: {
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  countdownValue: {
    fontSize: 42,
    fontWeight: '800',
    color: palette.secondary,
    fontVariant: ['tabular-nums'],
  },
  countdownLabel: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: spacing.xs,
  },
  // Route summary
  routeSummary: {
    padding: spacing.lg,
    width: '100%',
    marginBottom: spacing.xl,
  },
  routeSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  routeSummaryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  routeSummaryText: {
    ...typography.bodyMd,
    color: palette.onSurface,
    fontWeight: '500',
  },
  routeSummaryConnector: {
    width: 2,
    height: 16,
    backgroundColor: palette.surfaceContainerHigh,
    marginLeft: 4,
    marginVertical: 2,
  },
  // Match found
  matchFoundContent: {
    alignItems: 'center',
    paddingTop: spacing.xxxl,
  },
  matchFoundIcon: {
    marginBottom: spacing.xl,
  },
  matchFoundTitle: {
    ...typography.displaySm,
    color: palette.tertiary,
    fontWeight: '800',
    marginBottom: spacing.sm,
  },
  matchFoundSubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: spacing.xxl,
    paddingHorizontal: spacing.xl,
  },
  // Expired / Cancelled
  expiredContent: {
    alignItems: 'center',
    paddingTop: spacing.xxxl,
  },
  expiredIcon: {
    marginBottom: spacing.xl,
  },
  expiredTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  expiredSubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: spacing.xxl,
    paddingHorizontal: spacing.xl,
    lineHeight: 22,
  },
  expiredActions: {
    flexDirection: 'row',
    gap: spacing.md,
    width: '100%',
  },
});
