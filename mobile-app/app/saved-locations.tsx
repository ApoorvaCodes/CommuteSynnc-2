/**
 * Saved Locations screen.
 *
 * Shows the user's HOME / WORK / OTHER saved locations and lets them add, edit,
 * and delete entries. Used by `LocationSearchInput` callers — saved locations
 * appear at the top of the suggestion dropdown for one-tap selection.
 */
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
  Platform,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Chip from '../components/ui/Chip';
import Input from '../components/ui/Input';
import LocationSearchInput from '../components/ui/LocationSearchInput';
import { palette, typography, spacing, radius, shadows } from '../lib/theme';
import type { Location, SavedLocation, SavedLocationLabel } from '../lib/types';
import * as savedLocationService from '../services/savedLocations';

const LABEL_META: Record<
  SavedLocationLabel,
  { icon: keyof typeof Ionicons.glyphMap; color: string; tone: string }
> = {
  HOME: { icon: 'home', color: '#3b82f6', tone: '#dbeafe' },
  WORK: { icon: 'business', color: '#34d399', tone: '#dcfce7' },
  OTHER: { icon: 'bookmark', color: '#94a3b8', tone: '#e2e8f0' },
};

export default function SavedLocationsScreen() {
  const router = useRouter();

  const [items, setItems] = useState<SavedLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<SavedLocation | null>(null);
  const [label, setLabel] = useState<SavedLocationLabel>('HOME');
  const [name, setName] = useState('');
  const [location, setLocation] = useState<Location | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const fetchItems = useCallback(async () => {
    try {
      const list = await savedLocationService.listSavedLocations();
      setItems(list);
    } catch (err: any) {
      console.warn('saved locations fetch failed', err?.message);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await fetchItems();
      setLoading(false);
    })();
  }, [fetchItems]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchItems();
    setRefreshing(false);
  };

  const openCreate = () => {
    setEditing(null);
    setLabel('HOME');
    setName('');
    setLocation(undefined);
    setShowModal(true);
  };

  const openEdit = (item: SavedLocation) => {
    setEditing(item);
    setLabel(item.label);
    setName(item.name);
    setLocation(item.location);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !location) {
      Alert.alert('Missing fields', 'Pick a location and give it a name.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const updated = await savedLocationService.updateSavedLocation(editing.id, {
          label,
          name: name.trim(),
          location,
        });
        setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      } else {
        const created = await savedLocationService.createSavedLocation({
          label,
          name: name.trim(),
          location,
        });
        setItems((prev) => [created, ...prev]);
      }
      setShowModal(false);
    } catch (err: any) {
      const msg = err?.message ?? 'Failed to save location';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Save failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: SavedLocation) => {
    const doDelete = async () => {
      try {
        await savedLocationService.deleteSavedLocation(item.id);
        setItems((prev) => prev.filter((i) => i.id !== item.id));
      } catch (err: any) {
        Alert.alert('Delete failed', err?.message ?? 'Try again.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete "${item.name}"?`)) void doDelete();
    } else {
      Alert.alert('Delete location', `Remove "${item.name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.secondary} />
        }
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={palette.onSurface} />
        </TouchableOpacity>

        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Saved Locations</Text>
            <Text style={styles.subtitle}>
              Pin your home, hostel, and class block for one-tap pickup.
            </Text>
          </View>
          <Button
            title="Add"
            variant="primary"
            onPress={openCreate}
            icon={<Ionicons name="add" size={16} color="#fff" />}
          />
        </View>

        {loading ? (
          <Text style={styles.loadingHint}>Loading…</Text>
        ) : items.length === 0 ? (
          <Card variant="elevated" style={styles.emptyCard}>
            <Ionicons name="bookmark-outline" size={36} color={palette.outline} />
            <Text style={styles.emptyTitle}>No saved locations yet</Text>
            <Text style={styles.emptySubtitle}>
              Save a place once, reuse it on every schedule.
            </Text>
            <Button
              title="Add your first location"
              variant="primary"
              onPress={openCreate}
              style={{ marginTop: spacing.lg }}
            />
          </Card>
        ) : (
          items.map((item) => {
            const meta = LABEL_META[item.label];
            return (
              <Card key={item.id} variant="elevated" style={styles.itemCard}>
                <View style={styles.itemRow}>
                  <View style={[styles.itemIcon, { backgroundColor: meta.tone }]}>
                    <Ionicons name={meta.icon} size={20} color={meta.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.itemHeader}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      <Chip label={item.label} variant="status" color={meta.color} />
                    </View>
                    <Text style={styles.itemAddress} numberOfLines={2}>
                      {item.location.address}
                    </Text>
                  </View>
                </View>
                <View style={styles.itemActions}>
                  <TouchableOpacity onPress={() => openEdit(item)} style={styles.actionBtn}>
                    <Ionicons name="pencil-outline" size={16} color={palette.onSurface} />
                    <Text style={styles.actionLabel}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDelete(item)} style={styles.actionBtn}>
                    <Ionicons name="trash-outline" size={16} color={palette.error} />
                    <Text style={[styles.actionLabel, { color: palette.error }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </Card>
            );
          })
        )}

        <View style={{ height: spacing.xxxl }} />
      </ScrollView>

      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editing ? 'Edit Location' : 'Save Location'}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Ionicons name="close" size={24} color={palette.onSurface} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Label</Text>
            <View style={styles.labelRow}>
              {(Object.keys(LABEL_META) as SavedLocationLabel[]).map((key) => (
                <Chip
                  key={key}
                  label={key}
                  selected={label === key}
                  onPress={() => setLabel(key)}
                  variant="vibe"
                  style={styles.labelChip}
                />
              ))}
            </View>

            <Input
              label="Name"
              placeholder={
                label === 'HOME' ? 'Home' : label === 'WORK' ? 'Hostel' : 'Friend\'s place'
              }
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.fieldLabel}>Location</Text>
            <LocationSearchInput
              label=""
              placeholder="Search…"
              value={location}
              onSelect={setLocation}
              icon="location"
              iconColor={palette.secondary}
            />

            <Button
              title={editing ? 'Save Changes' : 'Save Location'}
              variant="primary"
              onPress={handleSave}
              loading={saving}
              disabled={!name.trim() || !location}
              fullWidth
              style={{ marginTop: spacing.xl }}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.headlineLg,
    color: palette.primary,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
  },
  loadingHint: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    paddingVertical: spacing.xxl,
    textAlign: 'center',
  },

  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    ...typography.titleLg,
    color: palette.onSurface,
    marginTop: spacing.md,
  },
  emptySubtitle: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    marginTop: spacing.xs,
    textAlign: 'center',
  },

  itemCard: {
    marginBottom: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  itemIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  itemName: {
    ...typography.titleMd,
    color: palette.onSurface,
    fontWeight: '700',
    flex: 1,
  },
  itemAddress: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
  },
  itemActions: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  actionLabel: {
    ...typography.labelMd,
    color: palette.onSurface,
    fontWeight: '600',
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
    marginBottom: spacing.xl,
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
    marginTop: spacing.md,
  },
  labelRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  labelChip: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
