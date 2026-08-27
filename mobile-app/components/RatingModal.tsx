/**
 * Rating modal — surfaced on ride completion. POSTs to /api/rides/{id}/ratings.
 *
 * Star tap selects the rating; optional text feedback. Backend enforces
 * one rating per (ride, rater) via uq_ratings_ride_rater.
 */
import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Button from './ui/Button';
import { palette, typography, spacing, radius, shadows } from '../lib/theme';
import * as rideService from '../services/rides';

interface Props {
  visible: boolean;
  rideId: string;
  otherUserName?: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export default function RatingModal({ visible, rideId, otherUserName, onClose, onSubmitted }: Props) {
  const [stars, setStars] = useState(5);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await rideService.rateRide(rideId, { stars, text: text.trim() || undefined });
      onSubmitted?.();
      onClose();
    } catch (err: any) {
      const code = err?.code;
      const msg =
        code === 'already_rated'
          ? 'You already rated this ride.'
          : err?.message ?? 'Failed to submit rating';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Rating failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>How was your ride?</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={22} color={palette.onSurface} />
            </TouchableOpacity>
          </View>

          {otherUserName ? (
            <Text style={styles.subtitle}>Rate {otherUserName}</Text>
          ) : (
            <Text style={styles.subtitle}>Your feedback stays private until the next ride.</Text>
          )}

          {/* Stars */}
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity
                key={n}
                onPress={() => setStars(n)}
                activeOpacity={0.7}
                hitSlop={8}
              >
                <Ionicons
                  name={n <= stars ? 'star' : 'star-outline'}
                  size={36}
                  color={n <= stars ? '#fbbf24' : palette.outline}
                />
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.starHint}>
            {stars === 5
              ? 'Excellent!'
              : stars === 4
              ? 'Great'
              : stars === 3
              ? 'Okay'
              : stars === 2
              ? 'Not great'
              : 'Poor'}
          </Text>

          <TextInput
            style={styles.textArea}
            value={text}
            onChangeText={setText}
            placeholder="Anything we should know? (optional)"
            placeholderTextColor={palette.outline}
            multiline
            numberOfLines={4}
            maxLength={1024}
          />

          <Button
            title="Submit Rating"
            variant="primary"
            onPress={handleSubmit}
            loading={submitting}
            fullWidth
            style={{ marginTop: spacing.lg }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  card: {
    backgroundColor: palette.surfaceContainerHigh,
    borderRadius: radius.md,
    padding: spacing.xl,
    ...shadows.floating,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.headlineSm,
    color: palette.primary,
    fontWeight: '700',
  },
  subtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.lg,
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: spacing.lg,
  },
  starHint: {
    ...typography.labelLg,
    color: palette.secondary,
    textAlign: 'center',
    fontWeight: '600',
    marginBottom: spacing.lg,
  },
  textArea: {
    ...typography.bodyMd,
    color: palette.onSurface,
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radius.sm,
    padding: spacing.md,
    minHeight: 96,
    textAlignVertical: 'top',
  },
});
