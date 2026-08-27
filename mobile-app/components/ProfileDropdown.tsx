/**
 * ProfileDropdown — Animated dropdown menu for header avatar (v2 — V2-2)
 *
 * Features:
 *  - Clickable avatar icon (gradient letter or photo)
 *  - Dropdown menu: Profile, Settings, Logout
 *  - Backdrop overlay to dismiss
 *  - Slide-down entrance animation
 *  - No role-based differences (same UI for all users)
 *
 * Design System:
 *  - surfaceContainerLowest background
 *  - shadows.floating
 *  - Pill-shaped items
 */
import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Pressable,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../store/authStore';
import { palette, typography, spacing, radius, shadows } from '../lib/theme';

export default function ProfileDropdown() {
  const { user, logout } = useAuthStore();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  const firstName = user?.name?.split(' ')[0] ?? 'U';

  const openMenu = () => {
    setVisible(true);
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 1,
        useNativeDriver: true,
        speed: 20,
        bounciness: 4,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeMenu = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => setVisible(false));
  };

  const handleNavigate = (route: string) => {
    closeMenu();
    // Small delay to let animation complete
    setTimeout(() => {
      if (route === 'profile') {
        router.push('/(tabs)/profile');
      }
      // Settings is part of the profile screen for now
      if (route === 'settings') {
        router.push('/(tabs)/profile');
      }
    }, 180);
  };

  const handleLogout = () => {
    closeMenu();
    setTimeout(() => {
      if (Platform.OS === 'web') {
        const confirmed = window.confirm('Are you sure you want to sign out?');
        if (confirmed) logout();
      } else {
        Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Sign Out', style: 'destructive', onPress: logout },
        ]);
      }
    }, 180);
  };

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-8, 0],
  });

  const items = [
    { key: 'profile', icon: 'person-outline', label: 'Profile', action: () => handleNavigate('profile') },
    { key: 'settings', icon: 'settings-outline', label: 'Settings', action: () => handleNavigate('settings') },
    { key: 'logout', icon: 'log-out-outline', label: 'Sign Out', action: handleLogout, danger: true },
  ];

  return (
    <View style={styles.container}>
      {/* Avatar Trigger */}
      <TouchableOpacity onPress={openMenu} style={styles.avatarButton} activeOpacity={0.8}>
        <LinearGradient
          colors={['#0051d5', '#316bf3']}
          style={styles.avatarGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Text style={styles.avatarLetter}>{firstName.charAt(0)}</Text>
        </LinearGradient>
      </TouchableOpacity>

      {/* Dropdown Overlay */}
      {visible && (
        <View style={StyleSheet.absoluteFill}>
          <Pressable style={styles.backdrop} onPress={closeMenu} />
          <Animated.View
            style={[
              styles.dropdown,
              {
                opacity: opacityAnim,
                transform: [{ translateY }],
              },
            ]}
          >
            {/* User info header */}
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownName}>{user?.name ?? 'User'}</Text>
              <Text style={styles.dropdownEmail}>{user?.email ?? ''}</Text>
            </View>

            <View style={styles.divider} />

            {/* Menu items */}
            {items.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.menuItem}
                onPress={item.action}
                activeOpacity={0.7}
              >
                <View style={styles.menuIcon}>
                  <Ionicons
                    name={item.icon as any}
                    size={18}
                    color={item.danger ? palette.error : palette.onSurfaceVariant}
                  />
                </View>
                <Text style={[styles.menuLabel, item.danger && styles.menuLabelDanger]}>
                  {item.label}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={palette.outline}
                />
              </TouchableOpacity>
            ))}
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    zIndex: 100,
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  avatarGradient: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    zIndex: 99,
  },
  dropdown: {
    position: 'absolute',
    top: 52,
    right: 0,
    width: 240,
    backgroundColor: palette.surfaceContainerHigh,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    zIndex: 100,
    ...shadows.floating,
  },
  dropdownHeader: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  dropdownName: {
    ...typography.titleSm,
    color: palette.onSurface,
    fontWeight: '700',
  },
  dropdownEmail: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: palette.surfaceContainerHigh,
    marginHorizontal: spacing.lg,
    marginVertical: spacing.xs,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  menuIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    ...typography.bodyMd,
    color: palette.onSurface,
    fontWeight: '500',
    flex: 1,
  },
  menuLabelDanger: {
    color: palette.error,
  },
});
