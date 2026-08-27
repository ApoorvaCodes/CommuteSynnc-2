/**
 * Tab Layout — Bottom navigation
 *
 * Tabs per wireframe:
 *  - Home (home dashboard)
 *  - Matches (ride matches)
 *  - Schedule (weekly planner)
 *  - Profile
 *
 * Design System:
 *  - No borders on tab bar — tonal shift only
 *  - Surface-container-lowest for tab bar
 *  - Secondary color for active tab
 */
import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { palette, typography, shadows } from '../../lib/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.secondary,
        tabBarInactiveTintColor: palette.outline,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: styles.tabBar,
        tabBarItemStyle: styles.tabItem,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="matches"
        options={{
          title: 'Matches',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="car-sport" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: 'Schedule',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: palette.surfaceContainerLowest,
    borderTopWidth: 0, // No top border per No-Line rule
    paddingTop: 8,
    paddingBottom: 8,
    height: 68,
    ...shadows.ambient,
  },
  tabLabel: {
    ...typography.labelSm,
    fontWeight: '500',
    marginTop: 2,
  },
  tabItem: {
    paddingVertical: 4,
  },
});
