/**
 * Schedule / Weekly Planner Screen
 *
 * Inspired by Stitch "Weekly Planner" wireframe:
 *  - "Sync your semester timetable with campus carpools"
 *  - List of schedule cards
 *  - Add new schedule modal
 *  - Edit/delete existing
 *  - Max 5 active schedules enforcement
 *  - Ride preferences
 *
 * v2 additions:
 *  - TimePicker (12h AM/PM) replaces raw text input (V2-4)
 *  - LocationSearchInput replaces radio lists (V2-3)
 *  - Optional stop location (V2-3)
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Modal,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import ScheduleCard from '../../components/ScheduleCard';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Chip from '../../components/ui/Chip';
import Card from '../../components/ui/Card';
import TimePicker from '../../components/ui/TimePicker';
import LocationSearchInput from '../../components/ui/LocationSearchInput';
import { useScheduleStore } from '../../store/scheduleStore';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';
import type { Schedule, DayOfWeek, Location, RidePreferences } from '../../lib/types';

const DAYS: { key: DayOfWeek; label: string }[] = [
  { key: 'MON', label: 'Mon' },
  { key: 'TUE', label: 'Tue' },
  { key: 'WED', label: 'Wed' },
  { key: 'THU', label: 'Thu' },
  { key: 'FRI', label: 'Fri' },
  { key: 'SAT', label: 'Sat' },
];



export default function ScheduleScreen() {
  const router = useRouter();
  const { schedules, isLoading, error, errorCode, fetch, create, remove, clearError } =
    useScheduleStore();
  const [showModal, setShowModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // New schedule form state
  const [label, setLabel] = useState('');
  const [time, setTime] = useState('');
  const [role, setRole] = useState<'DRIVER' | 'RIDER'>('RIDER');
  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>([]);
  const [pickupLocation, setPickupLocation] = useState<Location | undefined>(undefined);
  const [destLocation, setDestLocation] = useState<Location | undefined>(undefined);
  const [stopLocation, setStopLocation] = useState<Location | undefined>(undefined);
  const [showStop, setShowStop] = useState(false);
  const [prefs, setPrefs] = useState<RidePreferences>({
    womenOnly: false,
    quietRide: false,
    musicOk: false,
    maxDetourMinutes: 10,
  });

  useEffect(() => {
    fetch();
  }, []);

  // 412 vehicle_required gate. Surface a friendly prompt that routes to the
  // vehicle registration screen, which on save returns here.
  useEffect(() => {
    if (errorCode === 'vehicle_required') {
      const goRegister = () => {
        clearError();
        router.push('/vehicle-registration?returnTo=schedule');
      };
      const cancel = () => {
        clearError();
        setRole('RIDER');
      };
      const msg = 'Register a vehicle before creating a Driver schedule.';
      if (Platform.OS === 'web') {
        if (window.confirm(`${msg}\n\nGo register one now?`)) goRegister();
        else cancel();
      } else {
        Alert.alert('Vehicle required', msg, [
          { text: 'Switch to Rider', style: 'cancel', onPress: cancel },
          { text: 'Register Vehicle', onPress: goRegister },
        ]);
      }
    }
  }, [errorCode]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetch();
    setRefreshing(false);
  };

  const toggleDay = (day: DayOfWeek) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleCreate = async () => {
    if (selectedDays.length === 0 || !time || !pickupLocation || !destLocation) return;

    await create({
      dayOfWeek: selectedDays,
      departureTime: time,
      origin: pickupLocation,
      destination: destLocation,
      label: label || undefined,
      preferences: prefs,
      role,
    });

    // If the create failed with vehicle_required, the modal stays open so the
    // user can switch role or proceed to vehicle registration via the alert.
    if (useScheduleStore.getState().errorCode) return;

    setShowModal(false);
    resetForm();
  };

  const handleDelete = (id: string) => {
    if (Platform.OS === 'web') {
      if (window.confirm('Delete Schedule\n\nAre you sure you want to remove this schedule?')) {
        remove(id);
      }
    } else {
      Alert.alert('Delete Schedule', 'Are you sure you want to remove this schedule?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => remove(id) },
      ]);
    }
  };

  const resetForm = () => {
    setLabel('');
    setTime('');
    setSelectedDays([]);
    setPickupLocation(undefined);
    setDestLocation(undefined);
    setStopLocation(undefined);
    setShowStop(false);
    setPrefs({ womenOnly: false, quietRide: false, musicOk: false, maxDetourMinutes: 10 });
  };

  const activeSchedules = schedules.filter((s) => s.isActive);
  const canAdd = activeSchedules.length < 5;

  const hasWomenOnly = activeSchedules.some(s => s.preferences?.womenOnly);
  const hasQuietRide = activeSchedules.some(s => s.preferences?.quietRide);
  const hasMusicOk = activeSchedules.some(s => s.preferences?.musicOk);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.secondary} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Weekly Planner</Text>
            <Text style={styles.subtitle}>
              Sync your semester timetable with campus carpools.
            </Text>
          </View>
        </View>

        {/* Schedule count */}
        <View style={styles.countRow}>
          <Text style={styles.countText}>
            {activeSchedules.length}/5 active schedules
          </Text>
          {canAdd && (
            <Button
              title="Add Schedule"
              variant="primary"
              onPress={() => setShowModal(true)}
              icon={<Ionicons name="add" size={18} color="#fff" />}
            />
          )}
        </View>

        {/* Error Message */}
        {error && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color={palette.error} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={clearError}>
              <Ionicons name="close" size={16} color={palette.outline} />
            </TouchableOpacity>
          </View>
        )}

        {/* Schedule List */}
        {activeSchedules.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="calendar-outline" size={48} color={palette.outline} />
            <Text style={styles.emptyTitle}>No schedules yet</Text>
            <Text style={styles.emptySubtitle}>
              Add your commute schedule to find matched rides
            </Text>
            <Button
              title="Create First Schedule"
              variant="primary"
              onPress={() => setShowModal(true)}
              style={{ marginTop: spacing.lg }}
            />
          </View>
        ) : (
          activeSchedules.map((schedule) => (
            <ScheduleCard
              key={schedule.id}
              schedule={schedule}
              onDelete={handleDelete}
            />
          ))
        )}

        {/* Ride Preferences Section */}
        {(hasWomenOnly || hasQuietRide || hasMusicOk) && (
          <View style={styles.prefSection}>
            <Text style={styles.sectionTitle}>Ride Preferences</Text>
            <Card variant="flat" style={styles.prefCard}>
              <View style={styles.prefGrid}>
                {hasWomenOnly && (
                  <Chip
                    label="👩 Women-only rides"
                    variant="vibe"
                    selected={true}
                  />
                )}
                {hasQuietRide && (
                  <Chip
                    label="🤫 Quiet rides"
                    variant="vibe"
                    selected={true}
                  />
                )}
                {hasMusicOk && (
                  <Chip
                    label="🎵 Music OK"
                    variant="vibe"
                    selected={true}
                  />
                )}
                <Chip
                  label="⏱️ Max 10 min detour"
                  variant="vibe"
                  selected={true}
                />
              </View>
            </Card>
          </View>
        )}

        <View style={{ height: spacing.xxxl }} />
      </ScrollView>

      {/* Create Schedule Modal */}
      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.modalSafe}>
          <ScrollView contentContainerStyle={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Schedule</Text>
              <TouchableOpacity onPress={() => { setShowModal(false); resetForm(); }}>
                <Ionicons name="close" size={24} color={palette.onSurface} />
              </TouchableOpacity>
            </View>

            <Input
              label="Label (optional)"
              placeholder="e.g., Morning Lab Session"
              value={label}
              onChangeText={setLabel}
            />

            {/* Role selector — DRIVER requires a registered vehicle (ADR-14) */}
            <Text style={styles.fieldLabel}>I'm offering this commute as a</Text>
            <View style={styles.roleRow}>
              <TouchableOpacity
                onPress={() => setRole('RIDER')}
                activeOpacity={0.85}
                style={[styles.roleCard, role === 'RIDER' && styles.roleCardActive]}
              >
                <Ionicons
                  name="person-outline"
                  size={20}
                  color={role === 'RIDER' ? palette.secondary : palette.onSurface}
                />
                <Text style={[styles.roleLabel, role === 'RIDER' && styles.roleLabelActive]}>
                  Rider
                </Text>
                <Text style={styles.roleHint}>Looking for a ride</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setRole('DRIVER')}
                activeOpacity={0.85}
                style={[styles.roleCard, role === 'DRIVER' && styles.roleCardActive]}
              >
                <Ionicons
                  name="car-sport-outline"
                  size={20}
                  color={role === 'DRIVER' ? palette.secondary : palette.onSurface}
                />
                <Text style={[styles.roleLabel, role === 'DRIVER' && styles.roleLabelActive]}>
                  Driver
                </Text>
                <Text style={styles.roleHint}>Offering seats</Text>
              </TouchableOpacity>
            </View>

            <TimePicker
              label="Departure Time"
              value={time}
              onChange={setTime}
            />

            {/* Day selector */}
            <Text style={styles.fieldLabel}>Days</Text>
            <View style={styles.dayGrid}>
              {DAYS.map((day) => (
                <Chip
                  key={day.key}
                  label={day.label}
                  selected={selectedDays.includes(day.key)}
                  onPress={() => toggleDay(day.key)}
                  variant="vibe"
                  style={styles.dayChipModal}
                />
              ))}
            </View>

            {/* Pickup location — v2: LocationSearchInput (V2-3) */}
            <Text style={styles.fieldLabel}>Pickup Location</Text>
            <LocationSearchInput
              label=""
              placeholder="Search pickup location..."
              value={pickupLocation}
              onSelect={setPickupLocation}
              icon="navigate"
              iconColor={palette.secondary}
            />

            {/* Destination — v2: LocationSearchInput (V2-3) */}
            <Text style={styles.fieldLabel}>Destination</Text>
            <LocationSearchInput
              label=""
              placeholder="Search destination..."
              value={destLocation}
              onSelect={setDestLocation}
              icon="flag"
              iconColor={palette.tertiary}
            />

            {/* Optional Stop — v2 (V2-3) */}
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
                  <TouchableOpacity onPress={() => { setShowStop(false); setStopLocation(undefined); }}>
                    <Ionicons name="close-circle" size={18} color={palette.error} />
                  </TouchableOpacity>
                </View>
                <LocationSearchInput
                  label=""
                  placeholder="Search stop location..."
                  value={stopLocation}
                  onSelect={setStopLocation}
                  icon="location"
                  iconColor={palette.onSurfaceVariant}
                />
              </View>
            )}

            {/* Preferences */}
            <Text style={styles.fieldLabel}>Preferences</Text>
            <View style={styles.prefGrid}>
              <Chip
                label="👩 Women only"
                selected={prefs.womenOnly}
                onPress={() => setPrefs((p) => ({ ...p, womenOnly: !p.womenOnly }))}
                variant="vibe"
              />
              <Chip
                label="🤫 Quiet ride"
                selected={prefs.quietRide}
                onPress={() => setPrefs((p) => ({ ...p, quietRide: !p.quietRide }))}
                variant="vibe"
              />
              <Chip
                label="🎵 Music OK"
                selected={prefs.musicOk}
                onPress={() => setPrefs((p) => ({ ...p, musicOk: !p.musicOk }))}
                variant="vibe"
              />
            </View>

            <Button
              title="Create Schedule"
              variant="primary"
              onPress={handleCreate}
              fullWidth
              disabled={selectedDays.length === 0 || !time || !pickupLocation || !destLocation}
              loading={isLoading}
              style={{ marginTop: spacing.xl }}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.background,
  },
  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  header: {
    marginBottom: spacing.lg,
    paddingRight: spacing.xxl,
  },
  title: {
    ...typography.headlineLg,
    color: palette.primary,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.bodyLg,
    color: palette.onSurfaceVariant,
  },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  countText: {
    ...typography.labelLg,
    color: palette.onSurfaceVariant,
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
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
  },
  emptyTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  emptySubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
  },
  prefSection: {
    marginTop: spacing.xl,
  },
  sectionTitle: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '600',
    marginBottom: spacing.md,
  },
  prefCard: {
    padding: spacing.lg,
  },
  prefGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  // Modal
  modalSafe: {
    flex: 1,
    backgroundColor: palette.background,
  },
  modalContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  modalTitle: {
    ...typography.headlineMd,
    color: palette.primary,
    fontWeight: '700',
  },
  fieldLabel: {
    ...typography.labelLg,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.sm,
    marginTop: spacing.lg,
  },
  dayGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  dayChipModal: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  locationList: {
    gap: spacing.sm,
  },
  locationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
  },
  locationItemSelected: {
    backgroundColor: palette.surfaceContainerLow,
  },
  locationText: {
    ...typography.bodyMd,
    color: palette.onSurface,
  },
  locationTextSelected: {
    fontWeight: '600',
    color: palette.secondary,
  },
  // Role selector
  roleRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  roleCard: {
    flex: 1,
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'flex-start',
    gap: 4,
    ...shadows.ambient,
  },
  roleCardActive: {
    backgroundColor: palette.secondaryFixed,
  },
  roleLabel: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
    marginTop: 4,
  },
  roleLabelActive: { color: palette.secondary },
  roleHint: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
  },

  // v2: Add Stop button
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
});
