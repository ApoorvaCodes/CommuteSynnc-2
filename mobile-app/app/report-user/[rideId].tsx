/**
 * Report User screen.
 *
 * Triggered from a ride detail's "Report" CTA. Submits a report against the
 * other party on the ride. Server auto-suspends a target after 2 distinct
 * reporters within 30 days (handled in platform.service.create_report).
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';

import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';
import { useAuthStore } from '../../store/authStore';
import type { ReportCategory } from '../../lib/types';
import * as rideService from '../../services/rides';
import * as reportService from '../../services/reports';

const CATEGORIES: { key: ReportCategory; label: string; icon: keyof typeof Ionicons.glyphMap; tone: string }[] = [
  { key: 'HARASSMENT', label: 'Harassment', icon: 'warning-outline', tone: '#fee2e2' },
  { key: 'UNSAFE_DRIVING', label: 'Unsafe driving', icon: 'speedometer-outline', tone: '#fef3c7' },
  { key: 'NO_SHOW', label: 'No-show', icon: 'alarm-outline', tone: '#dbeafe' },
  { key: 'INAPPROPRIATE', label: 'Inappropriate behavior', icon: 'flag-outline', tone: '#fce7f3' },
  { key: 'OTHER', label: 'Other', icon: 'ellipsis-horizontal-circle-outline', tone: '#e2e8f0' },
];

export default function ReportUserScreen() {
  const router = useRouter();
  const { rideId } = useLocalSearchParams<{ rideId: string }>();
  const { user } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [targetUserId, setTargetUserId] = useState<string | null>(null);
  const [targetName, setTargetName] = useState<string>('');
  const [category, setCategory] = useState<ReportCategory>('OTHER');
  const [description, setDescription] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const ride = await rideService.getRide(rideId);
        if (!ride || !mounted) return;
        const otherId =
          ride.driverUserId && user?.id && ride.driverUserId !== user.id
            ? ride.driverUserId
            : ride.riderUserId;
        setTargetUserId(otherId);
        setTargetName(otherId === ride.driverUserId ? 'the driver' : 'the rider');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [rideId, user?.id]);

  const handleSubmit = async () => {
    if (!targetUserId) return;
    setSubmitting(true);
    try {
      await reportService.reportUser({
        targetUserId,
        rideId,
        category,
        description: description.trim() || null,
      });
      const msg =
        'Your report has been filed. We will review it and reach out if we need more details.';
      if (Platform.OS === 'web') {
        window.alert(msg);
        router.back();
      } else {
        Alert.alert('Report submitted', msg, [{ text: 'OK', onPress: () => router.back() }]);
      }
    } catch (err: any) {
      const msg = err?.message ?? 'Failed to submit report';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Submit failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={palette.onSurface} />
        </TouchableOpacity>

        <Text style={styles.title}>Report a concern</Text>
        <Text style={styles.subtitle}>
          {loading
            ? 'Loading ride details…'
            : `File a report about ${targetName} on this ride. We treat every report seriously.`}
        </Text>

        <Card variant="flat" style={styles.privacyCard}>
          <Ionicons name="shield-checkmark-outline" size={18} color={palette.tertiary} />
          <Text style={styles.privacyText}>
            Reports are anonymous to the other party. Two distinct reports against
            someone within 30 days auto-suspends them pending review.
          </Text>
        </Card>

        <Text style={styles.sectionLabel}>Category</Text>
        <View style={styles.categoryGrid}>
          {CATEGORIES.map((c) => {
            const active = category === c.key;
            return (
              <TouchableOpacity
                key={c.key}
                onPress={() => setCategory(c.key)}
                activeOpacity={0.85}
                style={[styles.categoryCard, active && styles.categoryCardActive]}
              >
                <View style={[styles.categoryIcon, { backgroundColor: c.tone }]}>
                  <Ionicons name={c.icon} size={18} color={palette.onSurface} />
                </View>
                <Text style={[styles.categoryLabel, active && styles.categoryLabelActive]}>
                  {c.label}
                </Text>
                {active && <Ionicons name="checkmark-circle" size={18} color={palette.secondary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        <Input
          label="Describe what happened (optional)"
          placeholder="What did the person do that concerned you?"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={5}
          maxLength={2000}
        />

        <Button
          title="Submit Report"
          variant="danger"
          onPress={handleSubmit}
          loading={submitting}
          disabled={loading || !targetUserId}
          fullWidth
          icon={<Ionicons name="flag" size={18} color={palette.error} />}
          style={{ marginTop: spacing.xl }}
        />

        <Text style={styles.legalNote}>
          For emergencies, contact local authorities. CommuteSync's report queue is
          monitored business hours only.
        </Text>

        <View style={{ height: spacing.xxxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  scrollContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },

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
    ...typography.bodyLg,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.lg,
  },

  privacyCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  privacyText: {
    ...typography.bodySm,
    color: palette.onSurface,
    flex: 1,
    lineHeight: 18,
  },

  sectionLabel: {
    ...typography.labelLg,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.sm,
  },
  categoryGrid: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    ...shadows.ambient,
  },
  categoryCardActive: {
    backgroundColor: palette.secondaryFixed,
  },
  categoryIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryLabel: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
    flex: 1,
  },
  categoryLabelActive: { color: palette.secondary },

  legalNote: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
});
