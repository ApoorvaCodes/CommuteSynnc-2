/**
 * Home Dashboard Screen (v2 — Wireframe-aligned + modernized)
 *
 * Stitch wireframe gaps fixed:
 *  ✅ Header bar with notification bell + avatar
 *  ✅ "Good morning, Arya" with display typography
 *  ✅ "Your ride to BMSCE starts at 8:20 AM" subtitle
 *  ✅ Active trip card with gradient accent stripe, route dots, ₹42 estimated split
 *  ✅ Stats row: ₹520 saved, 8.4 kg CO₂, 4 classmates
 *  ✅ Upcoming Schedule card with gradient icon
 *  ✅ "ACTIVE MATCH" badge on ride card
 *  ✅ Glassmorphism-inspired overlay on stats
 *
 * v2 additions:
 *  - ProfileDropdown replaces static avatar (V2-2)
 *  - "Book Now" CTA for instant booking (V2-1)
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Card from '../../components/ui/Card';
import Chip from '../../components/ui/Chip';
import StatsCard from '../../components/StatsCard';
import ProfileDropdown from '../../components/ProfileDropdown';
import { useAuthStore } from '../../store/authStore';
import { useScheduleStore } from '../../store/scheduleStore';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';
import type { HomePayload, Match, RideExt, UserStats } from '../../lib/types';
import * as dashboardService from '../../services/dashboard';
import { onMatchFound } from '../../services/socketClient';

const { width } = Dimensions.get('window');

const EMPTY_STATS: UserStats = {
  moneySaved: 0,
  co2Reduced: 0,
  ridesCompleted: 0,
  regularRidemates: 0,
};

// Helper to find the absolute next Date occurrence for a given schedule
const getNextOccurrence = (schedule: any): Date | null => {
  if (!schedule.isActive || !schedule.dayOfWeek || !schedule.dayOfWeek.length) return null;
  
  const now = new Date();
  const currentDayOfWeek = now.getDay(); // 0 (Sun) to 6 (Sat)
  const dayStrMap = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  
  const [hours, minutes] = schedule.departureTime.split(':').map(Number);
  
  let minDiff = Infinity;
  let nextDate: Date | null = null;

  schedule.dayOfWeek.forEach((dayStr: string) => {
    const targetDayInt = dayStrMap.indexOf(dayStr);
    if (targetDayInt === -1) return;
    
    let daysToWait = targetDayInt - currentDayOfWeek;
    
    if (daysToWait === 0) {
      const targetTime = new Date(now);
      targetTime.setHours(hours, minutes, 0, 0);
      if (targetTime <= now) {
        daysToWait = 7;
      }
    } else if (daysToWait < 0) {
      daysToWait += 7;
    }
    
    const candidateDate = new Date(now);
    candidateDate.setDate(now.getDate() + daysToWait);
    candidateDate.setHours(hours, minutes, 0, 0);
    
    const diff = candidateDate.getTime() - now.getTime();
    if (diff < minDiff) {
      minDiff = diff;
      nextDate = candidateDate;
    }
  });
  
  return nextDate;
};

export default function HomeScreen() {
  const { user } = useAuthStore();
  const { schedules, fetch: fetchSchedules } = useScheduleStore();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [home, setHome] = useState<HomePayload>({
    stats: EMPTY_STATS,
    activeRide: null,
    nextMatch: null,
  });

  const stats = home.stats;
  const activeRide = home.activeRide as RideExt | null;
  const nextMatch = home.nextMatch as Match | null;
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.name?.split(' ')[0] ?? 'there';

  const refreshHome = async () => {
    try {
      const payload = await dashboardService.getHome();
      setHome(payload);
    } catch {
      // best-effort
    }
  };

  useEffect(() => {
    void fetchSchedules();
    void refreshHome();
    const off = onMatchFound(() => {
      void refreshHome();
    });
    return off;
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchSchedules(), refreshHome()]);
    setRefreshing(false);
  };

  let nextSchedule: any = null;
  let minTime = Infinity;

  schedules.forEach(s => {
    const nextTime = getNextOccurrence(s);
    if (nextTime) {
      const diff = nextTime.getTime() - Date.now();
      if (diff < minTime) {
        minTime = diff;
        nextSchedule = s;
      }
    }
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.secondary} />
        }
      >
        {/* ── Top Bar ── */}
        <View style={styles.topBar}>
          <View>
            <Text style={styles.greeting}>{greeting},</Text>
            <Text style={styles.userName}>{firstName}</Text>
          </View>
          <View style={styles.topBarRight}>
            <TouchableOpacity style={styles.iconButton}>
              <Ionicons name="notifications-outline" size={22} color={palette.onSurface} />
              <View style={styles.notifDot} />
            </TouchableOpacity>
            {/* v2 (V2-2): ProfileDropdown replaces static avatar */}
            <ProfileDropdown />
          </View>
        </View>

        {/* Ride hint */}
        {activeRide && (
          <Text style={styles.rideHint}>
            {activeRide.status === 'ACTIVE'
              ? 'Ride in progress — tap to track'
              : 'Your next ride is locked in'}
          </Text>
        )}

        {/* ── Active Trip Card ── */}
        {activeRide && (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => router.push(`/ride/${activeRide.id}`)}
            style={styles.activeCardOuter}
          >
            <LinearGradient
              colors={['#0051d5', '#316bf3', '#6366f1']}
              style={styles.activeCardGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <View style={styles.activeTopRow}>
                <View style={styles.activeBadge}>
                  <View style={styles.activePulse} />
                  <Text style={styles.activeBadgeText}>{activeRide.status}</Text>
                </View>
                <View style={styles.fareBlock}>
                  <Text style={styles.fareAmount}>v{activeRide.version}</Text>
                  <Text style={styles.fareLabel}>Tap to track</Text>
                </View>
              </View>

              {/* Route */}
              <View style={styles.routeBlock}>
                <View style={styles.routeStop}>
                  <View style={styles.routeDotWhite} />
                  <View>
                    <Text style={styles.routeStopLabel}>Pickup</Text>
                    <Text style={styles.routeStopName} numberOfLines={1}>
                      {activeRide.originAddress ?? 'Pickup location'}
                    </Text>
                  </View>
                </View>
                <View style={styles.routeConnectorWhite} />
                <View style={styles.routeStop}>
                  <View style={[styles.routeDotWhite, { backgroundColor: '#4ae176' }]} />
                  <View>
                    <Text style={styles.routeStopLabel}>Destination</Text>
                    <Text style={styles.routeStopName} numberOfLines={1}>
                      {activeRide.destinationAddress ?? 'Destination'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.activeBottom}>
                <View style={styles.riderChip}>
                  <Ionicons name="people" size={14} color="rgba(255,255,255,0.9)" />
                  <Text style={styles.riderChipText}>
                    {activeRide.driverUserId === user?.id ? 'You are driving' : 'Driver assigned'}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* ── Stats Row ── */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={styles.statIconCircle}>
              <Ionicons name="wallet-outline" size={18} color={palette.secondary} />
            </View>
            <Text style={styles.statValue}>₹{stats.moneySaved}</Text>
            <Text style={styles.statDesc}>saved this month{'\n'}on campus commute</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconCircle, { backgroundColor: '#dcfce7' }]}>
              <Ionicons name="leaf-outline" size={18} color={palette.tertiary} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
              <Text style={styles.statValue}>{stats.co2Reduced}</Text>
              <Text style={styles.statUnit}>kg</Text>
            </View>
            <Text style={styles.statDesc}>CO₂ reduced by{'\n'}sharing your rides</Text>
          </View>
        </View>

        {/* ── Community Card ── */}
        <View style={styles.communityCard}>
          <View style={[styles.statIconCircle, { backgroundColor: '#f5f3f3', marginBottom: 10 }]}>
            <Ionicons name="people-circle-outline" size={20} color={palette.primary} />
          </View>
          <Text style={styles.communityHighlight}>
            Ridden with the same classmates {stats.regularRidemates} times
          </Text>
          <Text style={styles.communitySubtext}>
            Building a reliable campus community
          </Text>
        </View>

        {/* ── Upcoming Schedule ── */}
        {nextSchedule && (
          <View style={styles.upcomingSection}>
            <Text style={styles.sectionTitle}>Upcoming Schedule</Text>
            <View style={styles.upcomingCard}>
              <View style={styles.upcomingRow}>
                <LinearGradient
                  colors={['#0051d5', '#316bf3']}
                  style={styles.upcomingIcon}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name="calendar-outline" size={18} color="#fff" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.upcomingLabel}>{nextSchedule.label ?? 'Commute'}</Text>
                  <Text style={styles.upcomingTime}>{nextSchedule.departureTime} Ride</Text>
                </View>
                <Chip
                  label={nextSchedule.dayOfWeek.length >= 5 ? 'Weekdays' : nextSchedule.dayOfWeek.join(', ')}
                  variant="info"
                />
              </View>
              <View style={styles.upcomingRoute}>
                <Ionicons name="navigate-outline" size={14} color={palette.onSurfaceVariant} />
                <Text style={styles.upcomingRouteText}>
                  {nextSchedule.origin.shortName} → {nextSchedule.destination.shortName}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ── Book Now CTA (v2 — V2-1) ── */}
        <TouchableOpacity
          onPress={() => router.push('/instant-booking')}
          activeOpacity={0.9}
          style={styles.bookNowOuter}
        >
          <LinearGradient
            colors={['#0051d5', '#316bf3', '#6366f1']}
            style={styles.bookNowGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0.5 }}
          >
            <View style={styles.bookNowContent}>
              <View style={styles.bookNowLeft}>
                <View style={styles.bookNowIcon}>
                  <Ionicons name="flash" size={20} color="#fff" />
                </View>
                <View>
                  <Text style={styles.bookNowTitle}>Book Now</Text>
                  <Text style={styles.bookNowSubtitle}>Find a ride instantly</Text>
                </View>
              </View>
              <View style={styles.bookNowArrow}>
                <Ionicons name="arrow-forward" size={20} color="rgba(255,255,255,0.9)" />
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ height: spacing.xxxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  scrollContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },

  // ── Top Bar ──
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  greeting: {
    ...typography.bodyLg,
    color: palette.onSurfaceVariant,
  },
  userName: {
    fontSize: 32,
    fontWeight: '800',
    color: palette.primary,
    letterSpacing: -0.5,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 10,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  avatarGradient: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  rideHint: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.xl,
    marginTop: spacing.xs,
  },

  // ── Active Trip Card ──
  activeCardOuter: {
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.xl,
    ...shadows.elevated,
  },
  activeCardGradient: {
    padding: spacing.xl,
    borderRadius: radius.md,
  },
  activeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.lg,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  activePulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4ae176',
  },
  activeBadgeText: {
    ...typography.labelSm,
    color: '#fff',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  fareBlock: { alignItems: 'flex-end' },
  fareAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#fff',
  },
  fareLabel: {
    ...typography.labelSm,
    color: 'rgba(255,255,255,0.7)',
  },
  routeBlock: {
    marginBottom: spacing.lg,
  },
  routeStop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  routeDotWhite: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ffffff',
  },
  routeStopLabel: {
    ...typography.labelSm,
    color: 'rgba(255,255,255,0.6)',
  },
  routeStopName: {
    ...typography.titleMd,
    color: '#ffffff',
    fontWeight: '700',
  },
  routeConnectorWhite: {
    width: 2,
    height: 20,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginLeft: 5,
    marginVertical: 2,
  },
  activeBottom: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  riderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  riderChipText: {
    ...typography.labelSm,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '500',
  },
  overlapChip: {
    backgroundColor: 'rgba(74,225,118,0.25)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  overlapText: {
    ...typography.labelSm,
    color: '#4ae176',
    fontWeight: '700',
  },

  // ── Stats Row ──
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.lg,
    ...shadows.ambient,
  },
  statIconCircle: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statValue: {
    fontSize: 26,
    fontWeight: '800',
    color: palette.primary,
  },
  statUnit: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    fontWeight: '500',
  },
  statDesc: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: spacing.xs,
    lineHeight: 18,
  },

  // ── Community Card ──
  communityCard: {
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  communityHighlight: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
  },
  communitySubtext: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: 4,
  },

  // ── Upcoming ──
  upcomingSection: { marginBottom: spacing.lg },
  sectionTitle: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  upcomingCard: {
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.lg,
    ...shadows.ambient,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  upcomingIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upcomingLabel: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
  },
  upcomingTime: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: 2,
  },
  upcomingRoute: {
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radius.sm,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  upcomingRouteText: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    fontWeight: '500',
  },

  // ── Book Now CTA (v2 — V2-1) ──
  bookNowOuter: {
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
    borderRadius: radius.md,
    overflow: 'hidden',
    shadowColor: '#0051d5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  bookNowGradient: {
    paddingVertical: spacing.lg + 2,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
  },
  bookNowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bookNowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bookNowIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookNowTitle: {
    ...typography.titleMd,
    color: '#fff',
    fontWeight: '700',
  },
  bookNowSubtitle: {
    ...typography.bodySm,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  bookNowArrow: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
