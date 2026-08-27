/**
 * MatchCard — Ride match display component
 *
 * Follows Stitch "Ride Matches" wireframe:
 *  - Driver/rider avatar placeholder, name, department
 *  - Pickup and drop locations
 *  - Match score visualization
 *  - Confirm/Decline buttons with optimistic UI
 *
 * Design System:
 *  - 24px card radius, no divider lines
 *  - Tonal separation between driver profile and route details
 *  - Ambient shadows
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Card from './ui/Card';
import Chip from './ui/Chip';
import Button from './ui/Button';
import { palette, typography, spacing, radius } from '../lib/theme';
import type { Match } from '../lib/types';

interface MatchCardProps {
  match: Match;
  currentUserId: string;
  onConfirm: (matchId: string, version: number) => void;
  onDecline: (matchId: string) => void;
}

export default function MatchCard({
  match,
  currentUserId,
  onConfirm,
  onDecline,
}: MatchCardProps) {
  const otherUser =
    match.userA.userId === currentUserId ? match.userB : match.userA;
  const isPending = match.status === 'PENDING';
  const scorePercent = Math.round(match.score * 100);

  return (
    <Card variant="elevated" style={styles.card}>
      {/* Driver/Rider Profile Section */}
      <View style={styles.profileSection}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{otherUser.name.charAt(0)}</Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.name}>{otherUser.name}</Text>
          <Text style={styles.department}>
            {otherUser.department} {otherUser.year ? `• ${otherUser.year}` : ''}
          </Text>
        </View>
        <View style={styles.scoreContainer}>
          <Text style={styles.scoreValue}>{scorePercent}%</Text>
          <Text style={styles.scoreLabel}>match</Text>
        </View>
      </View>

      {/* Route Details — separated by white space (no divider) */}
      <View style={styles.routeSection}>
        <View style={styles.routeItem}>
          <View style={[styles.routeDot, { backgroundColor: palette.secondary }]} />
          <View style={styles.routeText}>
            <Text style={styles.routeLabel}>Pickup</Text>
            <Text style={styles.routeValue}>{otherUser.origin.shortName}</Text>
          </View>
        </View>

        <View style={styles.routeConnector} />

        <View style={styles.routeItem}>
          <View style={[styles.routeDot, { backgroundColor: palette.tertiary }]} />
          <View style={styles.routeText}>
            <Text style={styles.routeLabel}>Drop</Text>
            <Text style={styles.routeValue}>{otherUser.destination.shortName}</Text>
          </View>
        </View>
      </View>

      {/* Time and Role chips */}
      <View style={styles.chipRow}>
        <Chip
          label={match.departureTime}
          variant="info"
          icon={<Ionicons name="time-outline" size={12} color={palette.onSecondaryFixed} />}
        />
        <Chip
          label={otherUser.role === 'DRIVER' ? '🚗 Driver' : '🧑 Rider'}
          variant="vibe"
        />
        <Chip
          label={match.direction === 'TO_CAMPUS' ? 'To Campus' : 'From Campus'}
          variant="vibe"
        />
      </View>

      {/* Status / Actions */}
      {isPending ? (
        <View style={styles.actionRow}>
          <Button
            title="Decline"
            variant="secondary"
            onPress={() => onDecline(match.id)}
            style={styles.actionBtn}
          />
          <Button
            title="Confirm Ride"
            variant="primary"
            onPress={() => onConfirm(match.id, match.version)}
            style={styles.actionBtn}
          />
        </View>
      ) : (
        <View style={styles.statusRow}>
          <Chip
            label={match.status}
            variant="status"
            color={getStatusColor(match.status)}
          />
        </View>
      )}
    </Card>
  );
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'CONFIRMED':
      return palette.tertiary;
    case 'ACTIVE':
      return '#0ea5e9';
    case 'COMPLETED':
      return palette.tertiary;
    case 'CANCELLED':
      return palette.error;
    case 'EXPIRED':
      return palette.outline;
    case 'INVALIDATED':
      return palette.error;
    default:
      return palette.secondary;
  }
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.lg,
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: palette.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...typography.titleMd,
    color: palette.primaryFixedDim,
    fontWeight: '700',
  },
  profileInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  name: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '600',
  },
  department: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: 2,
  },
  scoreContainer: {
    alignItems: 'center',
    backgroundColor: palette.surfaceContainerLow,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm,
  },
  scoreValue: {
    ...typography.titleSm,
    color: palette.tertiary,
    fontWeight: '700',
  },
  scoreLabel: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
  },
  routeSection: {
    marginBottom: spacing.lg,
    paddingLeft: spacing.xs,
  },
  routeItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  routeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  routeText: {
    marginLeft: spacing.md,
  },
  routeLabel: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    opacity: 0.6,
  },
  routeValue: {
    ...typography.bodyMd,
    color: palette.onSurface,
    fontWeight: '500',
  },
  routeConnector: {
    width: 2,
    height: 20,
    backgroundColor: palette.surfaceContainerHigh,
    marginLeft: 4,
    marginVertical: 2,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
    marginBottom: spacing.lg,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionBtn: {
    flex: 1,
  },
  statusRow: {
    alignItems: 'flex-start',
  },
});
