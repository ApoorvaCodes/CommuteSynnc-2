/**
 * TimePicker — 12-hour AM/PM Time Selection (v2 — V2-4)
 *
 * Design System:
 *  - Pill-shaped container (surfaceContainerHighest)
 *  - Hour (1–12) + Minute (00–59) scroll selectors
 *  - AM/PM toggle chips
 *  - Returns value in HH:mm (24h) format for backend compat
 *  - Displays in 12h format for UX
 */
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';

interface TimePickerProps {
  value: string; // HH:mm (24h) or empty
  onChange: (time: string) => void;
  label?: string;
}

/** Convert 24h HH:mm to 12h display */
function to12h(time24: string): { hour: number; minute: number; period: 'AM' | 'PM' } {
  const [h, m] = time24.split(':').map(Number);
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  const hour = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hour, minute: m ?? 0, period };
}

/** Convert 12h to 24h HH:mm */
function to24h(hour: number, minute: number, period: 'AM' | 'PM'): string {
  let h = hour;
  if (period === 'AM' && h === 12) h = 0;
  if (period === 'PM' && h !== 12) h += 12;
  return `${h.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5); // 0, 5, 10, ..., 55

export default function TimePicker({ value, onChange, label }: TimePickerProps) {
  const initial = value ? to12h(value) : { hour: 8, minute: 0, period: 'AM' as const };
  const [show, setShow] = useState(false);
  const [hour, setHour] = useState(initial.hour);
  const [minute, setMinute] = useState(initial.minute);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initial.period);

  useEffect(() => {
    if (value) {
      const parsed = to12h(value);
      setHour(parsed.hour);
      setMinute(parsed.minute);
      setPeriod(parsed.period);
    }
  }, [value]);

  const displayTime = value
    ? `${hour}:${minute.toString().padStart(2, '0')} ${period}`
    : 'Select time';

  const handleConfirm = () => {
    onChange(to24h(hour, minute, period));
    setShow(false);
  };

  return (
    <View style={styles.container}>
      {label && (
        <Text style={styles.label}>{label}</Text>
      )}
      <TouchableOpacity
        onPress={() => setShow(true)}
        style={styles.trigger}
        activeOpacity={0.7}
      >
        <Ionicons name="time-outline" size={18} color={palette.secondary} />
        <Text style={[styles.triggerText, !value && styles.placeholder]}>
          {displayTime}
        </Text>
        <Ionicons name="chevron-down" size={16} color={palette.onSurfaceVariant} />
      </TouchableOpacity>

      <Modal visible={show} transparent animationType="fade">
        <Pressable style={styles.backdrop} onPress={() => setShow(false)}>
          <Pressable style={styles.modal} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Select Time</Text>

            {/* Hour / Minute / Period Selectors */}
            <View style={styles.pickerRow}>
              {/* Hour Column */}
              <View style={styles.column}>
                <Text style={styles.columnLabel}>Hour</Text>
                <ScrollView
                  style={styles.scrollCol}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.scrollContent}
                >
                  {HOURS.map((h) => (
                    <TouchableOpacity
                      key={h}
                      onPress={() => setHour(h)}
                      style={[styles.cell, hour === h && styles.cellSelected]}
                    >
                      <Text style={[styles.cellText, hour === h && styles.cellTextSelected]}>
                        {h}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* Minute Column */}
              <View style={styles.column}>
                <Text style={styles.columnLabel}>Min</Text>
                <ScrollView
                  style={styles.scrollCol}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.scrollContent}
                >
                  {MINUTES.map((m) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setMinute(m)}
                      style={[styles.cell, minute === m && styles.cellSelected]}
                    >
                      <Text style={[styles.cellText, minute === m && styles.cellTextSelected]}>
                        {m.toString().padStart(2, '0')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* AM/PM Toggle */}
              <View style={styles.column}>
                <Text style={styles.columnLabel}>Period</Text>
                <View style={styles.periodCol}>
                  {(['AM', 'PM'] as const).map((p) => (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setPeriod(p)}
                      style={[styles.periodCell, period === p && styles.periodCellSelected]}
                    >
                      <Text style={[styles.periodText, period === p && styles.periodTextSelected]}>
                        {p}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Preview */}
            <View style={styles.preview}>
              <Text style={styles.previewText}>
                {hour}:{minute.toString().padStart(2, '0')} {period}
              </Text>
            </View>

            {/* Actions */}
            <View style={styles.actionRow}>
              <TouchableOpacity onPress={() => setShow(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleConfirm} style={styles.confirmBtn}>
                <Text style={styles.confirmText}>Set Time</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.labelMd,
    color: palette.onSurfaceVariant,
    opacity: 0.6,
    marginBottom: spacing.xs,
    marginLeft: spacing.lg,
  },
  trigger: {
    backgroundColor: palette.surfaceContainerHighest,
    borderRadius: radius.full,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  triggerText: {
    ...typography.bodyLg,
    color: palette.onSurface,
    flex: 1,
  },
  placeholder: {
    color: palette.outline,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modal: {
    width: '85%',
    maxWidth: 340,
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radius.md,
    padding: spacing.xl,
    ...shadows.floating,
  },
  modalTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  columnLabel: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scrollCol: {
    maxHeight: 200,
  },
  scrollContent: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  cell: {
    width: 52,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  cellSelected: {
    backgroundColor: palette.secondaryFixed,
  },
  cellText: {
    ...typography.bodyLg,
    color: palette.onSurfaceVariant,
    fontWeight: '500',
  },
  cellTextSelected: {
    color: palette.secondary,
    fontWeight: '700',
  },
  periodCol: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  periodCell: {
    width: 64,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodCellSelected: {
    backgroundColor: palette.secondaryFixed,
  },
  periodText: {
    ...typography.titleSm,
    color: palette.onSurfaceVariant,
    fontWeight: '600',
  },
  periodTextSelected: {
    color: palette.secondary,
    fontWeight: '800',
  },
  preview: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    backgroundColor: palette.surfaceContainerHighest,
    borderRadius: radius.sm,
    marginBottom: spacing.xl,
  },
  previewText: {
    ...typography.headlineMd,
    color: palette.secondary,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerHigh,
    alignItems: 'center',
  },
  cancelText: {
    ...typography.labelLg,
    color: palette.onSurface,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
    backgroundColor: palette.secondary,
    alignItems: 'center',
  },
  confirmText: {
    ...typography.labelLg,
    color: '#fff',
    fontWeight: '700',
  },
});
