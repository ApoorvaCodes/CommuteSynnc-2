/**
 * Vehicle Registration screen (ADR-14).
 *
 * Reached via:
 *  - Profile -> Vehicle Info -> Add/Edit
 *  - Schedule create -> 412 vehicle_required toast -> Register vehicle
 *
 * On save, returns to the originating screen via router.back().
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
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';

import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Card from '../components/ui/Card';
import Chip from '../components/ui/Chip';
import { palette, typography, spacing, radius, shadows } from '../lib/theme';
import type { FuelType, Vehicle } from '../lib/types';
import * as vehicleService from '../services/vehicle';

const FUEL_TYPES: { key: FuelType; label: string; emoji: string; co2: string }[] = [
  { key: 'PETROL', label: 'Petrol', emoji: '⛽', co2: '180 g/km' },
  { key: 'DIESEL', label: 'Diesel', emoji: '🛢️', co2: '200 g/km' },
  { key: 'CNG', label: 'CNG', emoji: '🔥', co2: '130 g/km' },
  { key: 'HYBRID', label: 'Hybrid', emoji: '⚡', co2: '110 g/km' },
  { key: 'ELECTRIC', label: 'Electric', emoji: '🔋', co2: '30 g/km' },
];

export default function VehicleRegistrationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ returnTo?: string }>();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [existing, setExisting] = useState<Vehicle | null>(null);

  const [fuelType, setFuelType] = useState<FuelType>('PETROL');
  const [seats, setSeats] = useState('4');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [plate, setPlate] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const v = await vehicleService.getMyVehicle();
        if (!mounted) return;
        if (v) {
          setExisting(v);
          setFuelType(v.fuelType);
          setSeats(String(v.seats));
          setMake(v.make ?? '');
          setModel(v.model ?? '');
          setPlate(v.registrationPlate ?? '');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async () => {
    const seatsNum = parseInt(seats, 10);
    if (!Number.isFinite(seatsNum) || seatsNum < 2 || seatsNum > 8) {
      Alert.alert('Invalid seats', 'Seats must be between 2 and 8.');
      return;
    }
    setSaving(true);
    try {
      await vehicleService.upsertVehicle({
        fuelType,
        seats: seatsNum,
        make: make.trim() || null,
        model: model.trim() || null,
        registrationPlate: plate.trim() || null,
      });
      if (params.returnTo === 'schedule') {
        router.replace('/(tabs)/schedule');
      } else {
        router.back();
      }
    } catch (err: any) {
      const msg = err?.message ?? 'Failed to save vehicle';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Save failed', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={palette.onSurface} />
        </TouchableOpacity>

        <Text style={styles.title}>{existing ? 'Edit Vehicle' : 'Register Vehicle'}</Text>
        <Text style={styles.subtitle}>
          We use your fuel type to compute the CO₂ saved per ride. Required before
          you can offer rides as a driver.
        </Text>

        {/* CO2 banner */}
        <View style={styles.co2BannerOuter}>
          <LinearGradient
            colors={['#0051d5', '#316bf3']}
            style={styles.co2BannerGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons name="leaf-outline" size={22} color="#fff" />
            <View style={{ flex: 1 }}>
              <Text style={styles.co2BannerTitle}>Why we need this</Text>
              <Text style={styles.co2BannerText}>
                Carpooling 20 km in a petrol vehicle with 3 people saves ~2.4 kg of CO₂.
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* Fuel type picker */}
        <Text style={styles.sectionLabel}>Fuel Type</Text>
        <View style={styles.fuelGrid}>
          {FUEL_TYPES.map((f) => {
            const active = fuelType === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setFuelType(f.key)}
                activeOpacity={0.85}
                style={[styles.fuelCard, active && styles.fuelCardActive]}
              >
                <Text style={styles.fuelEmoji}>{f.emoji}</Text>
                <Text style={[styles.fuelLabel, active && styles.fuelLabelActive]}>
                  {f.label}
                </Text>
                <Text style={[styles.fuelCo2, active && styles.fuelCo2Active]}>{f.co2}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Seats */}
        <Input
          label="Seats (including driver)"
          placeholder="4"
          value={seats}
          onChangeText={(t) => setSeats(t.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          maxLength={1}
        />

        {/* Make & Model */}
        <Input
          label="Make (optional)"
          placeholder="Maruti"
          value={make}
          onChangeText={setMake}
        />
        <Input
          label="Model (optional)"
          placeholder="Swift"
          value={model}
          onChangeText={setModel}
        />
        <Input
          label="Registration Plate (optional)"
          placeholder="KA-01-AB-1234"
          value={plate}
          onChangeText={(t) => setPlate(t.toUpperCase())}
          autoCapitalize="characters"
        />

        <Button
          title={existing ? 'Save Changes' : 'Register Vehicle'}
          variant="primary"
          onPress={handleSave}
          loading={saving || loading}
          fullWidth
          icon={<Ionicons name="car-sport" size={18} color="#fff" />}
          style={{ marginTop: spacing.xl }}
        />

        <Text style={styles.privacyHint}>
          Your registration plate stays private. We only show your make and model to
          confirmed ridemates.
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
    marginBottom: spacing.xl,
  },

  co2BannerOuter: {
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.xl,
    ...shadows.ambient,
  },
  co2BannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  co2BannerTitle: {
    ...typography.titleSm,
    color: '#fff',
    fontWeight: '700',
  },
  co2BannerText: {
    ...typography.bodySm,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },

  sectionLabel: {
    ...typography.labelLg,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  fuelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  fuelCard: {
    flexBasis: '31%',
    flexGrow: 1,
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    ...shadows.ambient,
  },
  fuelCardActive: {
    backgroundColor: palette.secondaryFixed,
  },
  fuelEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  fuelLabel: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
  },
  fuelLabelActive: { color: palette.secondary },
  fuelCo2: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    marginTop: 2,
  },
  fuelCo2Active: { color: palette.secondary, opacity: 0.8 },

  privacyHint: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
});
