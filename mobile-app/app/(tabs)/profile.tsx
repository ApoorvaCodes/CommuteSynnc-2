/**
 * Profile Screen (v2 — Header bar added + modernized)
 *
 * Stitch gaps fixed:
 *  ✅ Top header with page title and settings icon
 *  ✅ More polished trust level card
 *  ✅ Better stats layout
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Switch, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Card from '../../components/ui/Card';
import Chip from '../../components/ui/Chip';
import Button from '../../components/ui/Button';
import { useAuthStore } from '../../store/authStore';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';
import type { UserStats, Vehicle } from '../../lib/types';
import * as dashboardService from '../../services/dashboard';
import * as vehicleService from '../../services/vehicle';

const EMPTY_STATS: UserStats = {
  moneySaved: 0,
  co2Reduced: 0,
  ridesCompleted: 0,
  regularRidemates: 0,
};

export default function ProfileScreen() {
  const { user, logout } = useAuthStore();
  const router = useRouter();
  const [stats, setStats] = useState<UserStats>(EMPTY_STATS);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [home, veh] = await Promise.all([
          dashboardService.getHome().catch(() => null),
          vehicleService.getMyVehicle().catch(() => null),
        ]);
        if (!mounted) return;
        if (home?.stats) setStats(home.stats);
        setVehicle(veh ?? null);
      } catch {
        // best-effort — empty stats render gracefully
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      const confirmed = window.confirm('Are you sure you want to sign out?');
      if (confirmed) {
        logout();
      }
    } else {
      Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: logout },
      ]);
    }
  };

  const trustLevelLabel = (level: number) => {
    switch (level) {
      case 1: return 'Email Verified';
      case 2: return 'Profile Complete';
      case 3: return 'Trusted Rider';
      case 4: return 'Community Leader';
      default: return 'Unverified';
    }
  };
  const trustProgress = ((user?.trustLevel ?? 0) / 4) * 100;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ── Top Bar ── */}
        <View style={styles.topBar}>
          <Text style={styles.pageTitle}>Profile</Text>
          <TouchableOpacity style={styles.iconButton}>
            <Ionicons name="settings-outline" size={22} color={palette.onSurface} />
          </TouchableOpacity>
        </View>

        {/* ── Profile Card ── */}
        <View style={styles.profileCard}>
          <LinearGradient
            colors={['#0F172A', '#1e293b']}
            style={styles.profileGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={styles.avatarRow}>
              <View style={styles.avatarRing}>
                <LinearGradient
                  colors={['#0051d5', '#316bf3']}
                  style={styles.avatar}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Text style={styles.avatarText}>
                    {user?.name?.charAt(0)?.toUpperCase() ?? 'U'}
                  </Text>
                </LinearGradient>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.userName}>{user?.name ?? 'User'}</Text>
                <Text style={styles.userEmail}>{user?.email ?? ''}</Text>
              </View>
            </View>
            <View style={styles.deptChipRow}>
              <Chip
                label={user?.department ?? 'Department'}
                variant="status"
                color="#94a3b8"
                style={{ backgroundColor: 'rgba(255,255,255,0.1)' }}
              />
              {user?.year && (
                <Chip
                  label={user.year}
                  variant="status"
                  color="#94a3b8"
                  style={{ backgroundColor: 'rgba(255,255,255,0.1)' }}
                />
              )}
            </View>

            {/* v2 (V2-5): Contact info display */}
            <View style={styles.contactInfoRow}>
              <Ionicons name="call-outline" size={14} color="rgba(255,255,255,0.6)" />
              <Text style={styles.contactInfoText}>
                {user?.phone ?? 'Add phone number'}
              </Text>
            </View>
            <View style={styles.contactInfoRow}>
              <Ionicons name="mail-outline" size={14} color="rgba(255,255,255,0.6)" />
              <Text style={styles.contactInfoText}>
                {user?.contactEmail ?? user?.email}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* ── Trust Level ── */}
        <View style={styles.trustCard}>
          <View style={styles.trustHeader}>
            <View style={styles.trustIconCircle}>
              <Ionicons name="shield-checkmark" size={18} color={palette.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.trustTitle}>Trust Level</Text>
              <Text style={styles.trustSubtitle}>{trustLevelLabel(user?.trustLevel ?? 0)}</Text>
            </View>
            <View style={styles.trustBadge}>
              <Text style={styles.trustBadgeText}>L{user?.trustLevel ?? 0}</Text>
            </View>
          </View>
          <View style={styles.trustBarBg}>
            <LinearGradient
              colors={['#0051d5', '#316bf3']}
              style={[styles.trustBarFill, { width: `${trustProgress}%` }]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            />
          </View>
          <Text style={styles.trustHint}>Complete more rides to increase your trust level</Text>
        </View>

        {/* ── Stats ── */}
        <View style={styles.statsGrid}>
          <View style={styles.statBlock}>
            <Text style={styles.statVal}>{stats.ridesCompleted}</Text>
            <Text style={styles.statLbl}>Rides</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBlock}>
            <Text style={styles.statVal}>₹{stats.moneySaved}</Text>
            <Text style={styles.statLbl}>Saved</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBlock}>
            <Text style={styles.statVal}>{stats.co2Reduced}kg</Text>
            <Text style={styles.statLbl}>CO₂</Text>
          </View>
        </View>

        {/* ── Vehicle ── */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="car-sport-outline" size={20} color={palette.onSurface} />
            <Text style={styles.sectionTitle}>Vehicle Info</Text>
          </View>
          {vehicle ? (
            <>
              <Text style={styles.sectionHint}>
                {vehicle.make ?? 'Vehicle'} {vehicle.model ?? ''} ·{' '}
                {vehicle.fuelType.toLowerCase()} · {vehicle.seats} seats
              </Text>
              <Button
                title="Edit Vehicle"
                variant="secondary"
                onPress={() => router.push('/vehicle-registration')}
                icon={<Ionicons name="pencil-outline" size={16} color={palette.onSurface} />}
                style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              />
            </>
          ) : (
            <>
              <Text style={styles.sectionHint}>Add your vehicle to offer rides as a driver</Text>
              <Button
                title="Add Vehicle"
                variant="secondary"
                onPress={() => router.push('/vehicle-registration')}
                icon={<Ionicons name="add" size={16} color={palette.onSurface} />}
                style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              />
            </>
          )}
        </View>

        {/* ── Quick links ── */}
        <View style={styles.settingsCard}>
          <SettingsRow
            icon="bookmark-outline"
            title="Saved Locations"
            onPress={() => router.push('/saved-locations')}
          />
          <SettingsRow
            icon="time-outline"
            title="Ride History"
            onPress={() => router.push('/ride-history')}
          />
          <SettingsRow icon="notifications-outline" title="Notifications" />
          <SettingsRow icon="lock-closed-outline" title="Privacy & Security" />
          <SettingsRow icon="help-circle-outline" title="Help & Support" />
          <SettingsRow icon="information-circle-outline" title="About v1.0.0" showChevron={false} />
        </View>

        {/* Logout */}
        <Button
          title="Sign Out"
          variant="danger"
          onPress={handleLogout}
          fullWidth
          icon={<Ionicons name="log-out-outline" size={18} color={palette.error} />}
          style={{ marginTop: spacing.lg }}
        />

        <View style={{ height: spacing.xxxl * 2 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingsRow({
  icon,
  title,
  showChevron = true,
  onPress,
}: {
  icon: string;
  title: string;
  showChevron?: boolean;
  onPress?: () => void;
}) {
  return (
    <TouchableOpacity style={sStyles.row} activeOpacity={0.7} onPress={onPress}>
      <View style={sStyles.rowIcon}>
        <Ionicons name={icon as any} size={18} color={palette.onSurfaceVariant} />
      </View>
      <Text style={sStyles.rowTitle}>{title}</Text>
      {showChevron && <Ionicons name="chevron-forward" size={18} color={palette.outline} />}
    </TouchableOpacity>
  );
}

const sStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md + 2,
    gap: spacing.md,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    ...typography.bodyLg,
    color: palette.onSurface,
    fontWeight: '500',
    flex: 1,
  },
});

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  scrollContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: palette.primary,
    letterSpacing: -0.5,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileCard: {
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.lg,
    ...shadows.elevated,
  },
  profileGradient: {
    padding: spacing.xl,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    marginBottom: spacing.md,
  },
  avatarRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    padding: 3,
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#fff',
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
  },
  userEmail: {
    ...typography.bodyMd,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 2,
  },
  deptChipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },

  trustCard: {
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.xl,
    marginBottom: spacing.lg,
    ...shadows.ambient,
  },
  trustHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  trustIconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustTitle: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
  },
  trustSubtitle: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: 1,
  },
  trustBadge: {
    backgroundColor: palette.secondaryFixed,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  trustBadgeText: {
    ...typography.labelSm,
    color: palette.secondary,
    fontWeight: '800',
  },
  trustBarBg: {
    height: 6,
    backgroundColor: palette.surfaceContainerHigh,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  trustBarFill: {
    height: 6,
    borderRadius: 3,
  },
  trustHint: {
    ...typography.bodySm,
    color: palette.outline,
  },

  statsGrid: {
    flexDirection: 'row',
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.xl,
    marginBottom: spacing.lg,
    ...shadows.ambient,
  },
  statBlock: {
    flex: 1,
    alignItems: 'center',
  },
  statVal: {
    fontSize: 22,
    fontWeight: '800',
    color: palette.primary,
  },
  statLbl: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: palette.surfaceContainerHigh,
  },

  sectionCard: {
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.xl,
    marginBottom: spacing.lg,
    ...shadows.ambient,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  sectionTitle: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '700',
  },
  sectionHint: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
  },

  settingsCard: {
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    ...shadows.ambient,
  },

  // v2 (V2-5): Contact info
  contactInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  contactInfoText: {
    ...typography.bodySm,
    color: 'rgba(255,255,255,0.65)',
  },
});
