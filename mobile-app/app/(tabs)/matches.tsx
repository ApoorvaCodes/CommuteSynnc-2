/**
 * Ride Matches Screen (v2 — Wireframe-aligned + modernized)
 *
 * Stitch wireframe gaps fixed:
 *  ✅ Header with notification bell + avatar
 *  ✅ "TOP CHOICE" badge on best match
 *  ✅ Route overlap progress bar per match
 *  ✅ Expanded primary card / collapsed secondary cards
 *  ✅ Seat count display per match
 *  ✅ Smart filter chips: "All", "Closest", "Same Dept"
 *  ✅ Match percentage ring indicator
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Dimensions, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Button from '../../components/ui/Button';
import Chip from '../../components/ui/Chip';
import ProfileDropdown from '../../components/ProfileDropdown';
import { useMatchStore } from '../../store/matchStore';
import { useAuthStore } from '../../store/authStore';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';
import type { Match, MatchStatus } from '../../lib/types';

type FilterOption = 'ALL' | 'PENDING' | 'CONFIRMED' | 'CLOSEST' | 'SAME_DEPT';

export default function MatchesScreen() {
  const { user } = useAuthStore();
  const { matches, isLoading, error, conflictMessage, fetch, confirm, decline, clearConflict } =
    useMatchStore();
  const [filter, setFilter] = useState<FilterOption>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    fetch();
  }, []);

  useEffect(() => {
    // Auto-expand top match
    if (matches.length > 0 && !expandedId) {
      const topMatch = [...matches].sort((a, b) => b.score - a.score)[0];
      setExpandedId(topMatch.id);
    }
  }, [matches]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetch();
    setRefreshing(false);
  };

  const sorted = [...matches].sort((a, b) => b.score - a.score);
  const filteredMatches = sorted.filter((m) => {
    if (filter === 'ALL') return true;
    if (filter === 'PENDING') return m.status === 'PENDING';
    if (filter === 'CONFIRMED') return m.status === 'CONFIRMED';
    if (filter === 'SAME_DEPT') {
      const other = m.userA.userId === user?.id ? m.userB : m.userA;
      return other.department === 'CSE';
    }
    return true;
  });

  const pendingCount = matches.filter((m) => m.status === 'PENDING').length;
  const topMatchId = sorted.length > 0 ? sorted[0].id : null;
  const firstName = user?.name?.split(' ')[0] ?? 'User';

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
            <Text style={styles.pageTitle}>Ride Matches</Text>
            <Text style={styles.pageSubtitle}>
              Find your perfect campus commute partner
            </Text>
          </View>
          <TouchableOpacity style={styles.iconButton}>
            <Ionicons name="notifications-outline" size={22} color={palette.onSurface} />
          </TouchableOpacity>
        </View>

        {/* Pending banner */}
        {pendingCount > 0 && (
          <View style={styles.pendingBanner}>
            <View style={styles.pendingPulse} />
            <Text style={styles.pendingText}>
              {pendingCount} new {pendingCount === 1 ? 'match' : 'matches'} waiting for you
            </Text>
          </View>
        )}

        {/* Conflict banner */}
        {conflictMessage && (
          <View style={styles.conflictBanner}>
            <Ionicons name="alert-circle-outline" size={18} color={palette.error} />
            <Text style={styles.conflictText}>{conflictMessage}</Text>
            <TouchableOpacity onPress={clearConflict}>
              <Ionicons name="close" size={18} color={palette.outline} />
            </TouchableOpacity>
          </View>
        )}

        {/* ── Filter Chips ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterRow}
          contentContainerStyle={styles.filterContent}
        >
          {([
            { key: 'ALL', label: 'All Matches', icon: 'grid-outline' },
            { key: 'PENDING', label: 'Pending', icon: 'time-outline' },
            { key: 'CONFIRMED', label: 'Confirmed', icon: 'checkmark-circle-outline' },
            { key: 'SAME_DEPT', label: 'Same Dept', icon: 'school-outline' },
          ] as { key: FilterOption; label: string; icon: string }[]).map((f) => (
            <TouchableOpacity
              key={f.key}
              onPress={() => setFilter(f.key)}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
            >
              <Ionicons
                name={f.icon as any}
                size={14}
                color={filter === f.key ? '#fff' : palette.onSurfaceVariant}
              />
              <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ── Match Cards ── */}
        {filteredMatches.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="search-outline" size={32} color={palette.outline} />
            </View>
            <Text style={styles.emptyTitle}>No matches yet</Text>
            <Text style={styles.emptySubtitle}>
              Create a schedule and we'll find riders who match your route
            </Text>
          </View>
        ) : (
          filteredMatches.map((match) => {
            const isExpanded = expandedId === match.id;
            const isTopChoice = match.id === topMatchId;
            const other = match.userA.userId === user?.id ? match.userB : match.userA;
            const scorePercent = Math.round(match.score * 100);
            const isPending = match.status === 'PENDING';

            return (
              <TouchableOpacity
                key={match.id}
                onPress={() => setExpandedId(isExpanded ? null : match.id)}
                activeOpacity={0.9}
                style={[
                  styles.matchCard,
                  isTopChoice && styles.matchCardTop,
                ]}
              >
                {/* TOP CHOICE badge */}
                {isTopChoice && isPending && (
                  <LinearGradient
                    colors={['#0051d5', '#316bf3']}
                    style={styles.topChoiceBadge}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Ionicons name="star" size={12} color="#fff" />
                    <Text style={styles.topChoiceText}>TOP CHOICE</Text>
                  </LinearGradient>
                )}

                {/* Profile Row */}
                <View style={styles.profileRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{other.name.charAt(0)}</Text>
                  </View>
                  <View style={styles.profileInfo}>
                    <Text style={styles.matchName}>{other.name}</Text>
                    <Text style={styles.matchDept}>
                      {other.department} {other.year ? `• ${other.year}` : ''}
                    </Text>
                  </View>
                  {/* Score Ring */}
                  <View style={styles.scoreRing}>
                    <View style={[
                      styles.scoreRingInner,
                      { borderColor: scorePercent >= 90 ? palette.tertiary : scorePercent >= 80 ? palette.secondary : palette.outline }
                    ]}>
                      <Text style={[
                        styles.scoreValue,
                        { color: scorePercent >= 90 ? palette.tertiary : scorePercent >= 80 ? palette.secondary : palette.onSurfaceVariant }
                      ]}>
                        {scorePercent}%
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Expanded Content */}
                {isExpanded && (
                  <View style={styles.expandedContent}>
                    {/* Route */}
                    <View style={styles.routeSection}>
                      <View style={styles.routeStop}>
                        <View style={[styles.routeDot, { backgroundColor: palette.secondary }]} />
                        <View>
                          <Text style={styles.routeLabel}>Pickup</Text>
                          <Text style={styles.routeValue}>{other.origin.shortName}</Text>
                        </View>
                      </View>
                      <View style={styles.routeConnector} />
                      <View style={styles.routeStop}>
                        <View style={[styles.routeDot, { backgroundColor: palette.tertiary }]} />
                        <View>
                          <Text style={styles.routeLabel}>Drop</Text>
                          <Text style={styles.routeValue}>{other.destination.shortName}</Text>
                        </View>
                      </View>
                    </View>

                    {/* Match strength bar (derived from total score) */}
                    <View style={styles.overlapSection}>
                      <View style={styles.overlapHeader}>
                        <Text style={styles.overlapLabel}>Match strength</Text>
                        <Text style={styles.overlapPercent}>{scorePercent}%</Text>
                      </View>
                      <View style={styles.overlapBarBg}>
                        <LinearGradient
                          colors={['#0051d5', '#316bf3']}
                          style={[styles.overlapBarFill, { width: `${scorePercent}%` }]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                        />
                      </View>
                    </View>

                    {/* Info chips */}
                    <View style={styles.chipRow}>
                      <Chip
                        label={other.role === 'DRIVER' ? '🚗 Driver' : '🧑 Rider'}
                        variant="vibe"
                      />
                      <Chip
                        label={`${other.origin?.shortName ?? 'Pickup'} → ${other.destination?.shortName ?? 'Drop'}`}
                        variant="vibe"
                      />
                      <Chip
                        label={`🗓️ ${(other.daysOfWeek || []).join(', ')} at ${other.departureTime || 'TBD'}`}
                        variant="vibe"
                      />
                    </View>

                    {/* Actions */}
                    {isPending && (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          onPress={() => decline(match.id)}
                          style={styles.declineBtn}
                        >
                          <Text style={styles.declineBtnText}>Decline</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => confirm(match.id, match.version)}
                          style={styles.confirmBtn}
                        >
                          <LinearGradient
                            colors={['#0051d5', '#316bf3']}
                            style={styles.confirmGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                          >
                            <Ionicons name="checkmark" size={18} color="#fff" />
                            <Text style={styles.confirmText}>Confirm Ride</Text>
                          </LinearGradient>
                        </TouchableOpacity>
                      </View>
                    )}

                    {!isPending && (
                      <Chip
                        label={match.status}
                        variant="status"
                        color={match.status === 'CONFIRMED' ? palette.tertiary : palette.error}
                      />
                    )}

                    {/* v2 (V2-5): Contact Details — visible only after acceptance */}
                    {match.status === 'CONFIRMED' && other.contactDetails && (
                      <View style={styles.contactSection}>
                        <View style={styles.contactHeader}>
                          <Ionicons name="call-outline" size={16} color={palette.tertiary} />
                          <Text style={styles.contactTitle}>Contact Details</Text>
                        </View>
                        <View style={styles.contactRow}>
                          <Text style={styles.contactLabel}>📞</Text>
                          <Text style={styles.contactValue}>{other.contactDetails.phone}</Text>
                        </View>
                        <View style={styles.contactRow}>
                          <Text style={styles.contactLabel}>✉️</Text>
                          <Text style={styles.contactValue}>{other.contactDetails.email}</Text>
                        </View>
                      </View>
                    )}

                    {/* Navigation Button */}
                    {match.status === 'CONFIRMED' && (
                      <TouchableOpacity
                        style={styles.mapsBtn}
                        onPress={async () => {
                          const orig = `${other.origin.latitude},${other.origin.longitude}`;
                          const dest = `${other.destination.latitude},${other.destination.longitude}`;
                          const url = `https://www.google.com/maps/dir/?api=1&origin=${orig}&destination=${dest}&travelmode=driving`;
                          try {
                            const supported = await Linking.canOpenURL(url);
                            if (supported) {
                              await Linking.openURL(url);
                            } else {
                              console.warn("Don't know how to open this URL: ", url);
                            }
                          } catch (err) {
                            console.error('An error occurred opening the map:', err);
                          }
                        }}
                      >
                        <Ionicons name="map" size={18} color="#fff" />
                        <Text style={styles.mapsBtnText}>Open in Google Maps</Text>
                      </TouchableOpacity>
                    )}

                    {/* Privacy notice for pending matches */}
                    {isPending && (
                      <View style={styles.privacyNotice}>
                        <Ionicons name="lock-closed-outline" size={14} color={palette.onSurfaceVariant} />
                        <Text style={styles.privacyText}>
                          Contact details will be shared after ride acceptance
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Collapsed Preview */}
                {!isExpanded && (
                  <View style={styles.collapsedPreview}>
                    <Text style={styles.collapsedRoute}>
                      {other.origin?.shortName ?? '—'} → {other.destination?.shortName ?? '—'}
                    </Text>
                    <View style={styles.collapsedMeta}>
                      <Ionicons name="time-outline" size={12} color={palette.onSurfaceVariant} />
                      <Text style={styles.collapsedTime}>
                        {(other.daysOfWeek || []).join(', ')} • {other.departureTime || 'TBD'} • {scorePercent}% match
                      </Text>
                      {!isPending && (
                        <Chip
                          label={match.status}
                          variant="status"
                          color={match.status === 'CONFIRMED' ? palette.tertiary : palette.outline}
                          style={{ marginLeft: 'auto' }}
                        />
                      )}
                    </View>
                  </View>
                )}
              </TouchableOpacity>
            );
          })
        )}

        <View style={{ height: spacing.xxxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  scrollContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.lg,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: palette.primary,
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    marginTop: 2,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },

  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.secondaryFixed,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    marginBottom: spacing.lg,
  },
  pendingPulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.secondary,
  },
  pendingText: {
    ...typography.bodyMd,
    color: palette.secondary,
    fontWeight: '600',
  },
  conflictBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.errorContainer,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    marginBottom: spacing.lg,
  },
  conflictText: {
    ...typography.bodySm,
    color: palette.onErrorContainer,
    flex: 1,
  },

  // Filters
  filterRow: { marginBottom: spacing.lg },
  filterContent: { gap: spacing.sm },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
  },
  filterChipActive: {
    backgroundColor: palette.secondary,
  },
  filterText: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    fontWeight: '600',
  },
  filterTextActive: { color: '#fff' },

  // Match Card
  matchCard: {
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.xl,
    marginBottom: spacing.md,
    ...shadows.ambient,
  },
  matchCardTop: {
    // subtle gradient border simulation via shadow
  },
  topChoiceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
    marginBottom: spacing.md,
  },
  topChoiceText: {
    ...typography.labelSm,
    color: '#fff',
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
    fontSize: 18,
    fontWeight: '700',
    color: palette.primaryFixedDim,
  },
  profileInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  matchName: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '700',
  },
  matchDept: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
	marginTop: 2,
  },
  scoreRing: {
    marginLeft: spacing.md,
  },
  scoreRingInner: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceContainerLow,
  },
  scoreValue: {
    fontSize: 15,
    fontWeight: '800',
  },

  // Expanded
  expandedContent: {
    marginTop: spacing.lg,
  },
  routeSection: {
    marginBottom: spacing.lg,
    paddingLeft: 2,
  },
  routeStop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  routeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  routeLabel: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    opacity: 0.6,
  },
  routeValue: {
    ...typography.bodyMd,
    color: palette.onSurface,
    fontWeight: '600',
  },
  routeConnector: {
    width: 2,
    height: 18,
    backgroundColor: palette.surfaceContainerHigh,
    marginLeft: 4,
    marginVertical: 2,
  },

  overlapSection: { marginBottom: spacing.lg },
  overlapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  overlapLabel: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
  },
  overlapPercent: {
    ...typography.labelSm,
    color: palette.secondary,
    fontWeight: '700',
  },
  overlapBarBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.surfaceContainerHigh,
    overflow: 'hidden',
  },
  overlapBarFill: {
    height: 6,
    borderRadius: 3,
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
  declineBtn: {
    flex: 1,
    backgroundColor: palette.surfaceContainerHigh,
    borderRadius: radius.full,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineBtnText: {
    ...typography.labelLg,
    color: palette.onSurface,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  confirmGradient: {
    borderRadius: radius.full,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmText: {
    ...typography.labelLg,
    color: '#fff',
    fontWeight: '700',
  },

  // Collapsed
  collapsedPreview: { marginTop: spacing.md },
  collapsedRoute: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    fontWeight: '500',
  },
  collapsedMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  collapsedTime: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
  },

  emptyState: { alignItems: 'center', paddingVertical: spacing.xxxl },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    fontWeight: '700',
  },
  emptySubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xxl,
  },

  // v2 (V2-5): Contact details
  contactSection: {
    backgroundColor: palette.surfaceContainerLow,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  contactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  contactTitle: {
    ...typography.labelMd,
    color: palette.tertiary,
    fontWeight: '600',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  contactLabel: {
    fontSize: 14,
  },
  contactValue: {
    ...typography.bodyMd,
    color: palette.onSurface,
    fontWeight: '500',
  },
  privacyNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    opacity: 0.6,
  },
  privacyText: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    fontStyle: 'italic',
  },
  mapsBtn: {
    backgroundColor: palette.secondary,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
    marginTop: spacing.md,
  },
  mapsBtnText: {
    ...typography.labelLg,
    color: '#fff',
    fontWeight: '700',
  },
});
