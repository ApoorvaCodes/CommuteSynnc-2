/**
 * ScheduleCard — Schedule display component
 *
 * Shows a commute schedule with:
 *  - Day chips (MON, TUE, etc)
 *  - Departure time
 *  - Origin → Destination route
 *  - Label (if any)
 *  - Edit/Delete actions
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Card from './ui/Card';
import Chip from './ui/Chip';
import { palette, typography, spacing, radius } from '../lib/theme';
import type { Schedule } from '../lib/types';

interface ScheduleCardProps {
  schedule: Schedule;
  onEdit?: (schedule: Schedule) => void;
  onDelete?: (id: string) => void;
}

const DAY_LABELS: Record<string, string> = {
  MON: 'Mon',
  TUE: 'Tue',
  WED: 'Wed',
  THU: 'Thu',
  FRI: 'Fri',
  SAT: 'Sat',
};

function formatTime(timeStr: string) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':');
  let hour = parseInt(h, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${m} ${ampm}`;
}

export default function ScheduleCard({ schedule, onEdit, onDelete }: ScheduleCardProps) {
  return (
    <Card variant="elevated" style={styles.card}>
      {/* Header with label and time */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {schedule.label && (
            <Text style={styles.label}>{schedule.label}</Text>
          )}
          <View style={styles.timeRow}>
            <Ionicons name="time-outline" size={16} color={palette.secondary} />
            <Text style={styles.time}>{formatTime(schedule.departureTime)}</Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          {onEdit && (
            <TouchableOpacity onPress={() => onEdit(schedule)} style={styles.iconBtn}>
              <Ionicons name="pencil-outline" size={18} color={palette.onSurfaceVariant} />
            </TouchableOpacity>
          )}
          {onDelete && (
            <TouchableOpacity onPress={() => onDelete(schedule.id)} style={styles.iconBtn}>
              <Ionicons name="trash-outline" size={18} color={palette.error} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Route */}
      <View style={styles.routeSection}>
        <View style={styles.routeItem}>
          <View style={[styles.routeDot, { backgroundColor: palette.secondary }]} />
          <Text style={styles.routeText}>{schedule.origin.shortName}</Text>
        </View>
        <View style={styles.routeLine} />
        <View style={styles.routeItem}>
          <View style={[styles.routeDot, { backgroundColor: palette.tertiary }]} />
          <Text style={styles.routeText}>{schedule.destination.shortName}</Text>
        </View>
      </View>

      {/* Day chips */}
      <View style={styles.dayRow}>
        {(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const).map((day) => (
          <Chip
            key={day}
            label={DAY_LABELS[day]}
            selected={schedule.dayOfWeek.includes(day)}
            variant="vibe"
            style={styles.dayChip}
          />
        ))}
      </View>

      {/* Preferences */}
      {(schedule.preferences.womenOnly || schedule.preferences.quietRide || schedule.preferences.musicOk) && (
        <View style={styles.prefRow}>
          {schedule.preferences.womenOnly && (
            <Chip label="👩 Women Only" variant="status" color="#ec4899" />
          )}
          {schedule.preferences.quietRide && (
            <Chip label="🤫 Quiet" variant="vibe" />
          )}
          {schedule.preferences.musicOk && (
            <Chip label="🎵 Music OK" variant="vibe" />
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.lg,
  },
  headerLeft: {
    flex: 1,
  },
  label: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  time: {
    ...typography.headlineSm,
    color: palette.primary,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeSection: {
    marginBottom: spacing.lg,
    paddingLeft: spacing.xs,
  },
  routeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  routeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  routeText: {
    ...typography.bodyMd,
    color: palette.onSurface,
    fontWeight: '500',
  },
  routeLine: {
    width: 2,
    height: 18,
    backgroundColor: palette.surfaceContainerHigh,
    marginLeft: 4,
    marginVertical: 2,
  },
  dayRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    flexWrap: 'wrap',
    marginBottom: spacing.md,
  },
  dayChip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
  },
  prefRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
});
