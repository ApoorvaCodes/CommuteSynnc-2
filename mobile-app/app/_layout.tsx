/**
 * Root Layout — Auth guard + App initialization
 *
 * Responsibilities:
 *  1. Load Outfit font family
 *  2. Show branded LoadingScreen during init
 *  3. Auth routing: (auth) or (tabs)
 *  4. Initialize: Network monitor, Device ID, Session restore
 */
// Polyfill crypto.getRandomValues for React Native (required by uuid)
import 'react-native-get-random-values';
import React, { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { useAuthStore } from '../store/authStore';
import { initNetworkMonitor } from '../lib/networkMonitor';
import { getDeviceId } from '../lib/deviceId';
import { palette } from '../lib/theme';
import LoadingScreen from '../components/LoadingScreen';

export default function RootLayout() {
  const { isAuthenticated, isLoading: authLoading, restoreSession } = useAuthStore();
  const [initDone, setInitDone] = useState(false);
  const segments = useSegments();
  const router = useRouter();

  const [fontsLoaded] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
  });

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const init = async () => {
      try {
        cleanup = initNetworkMonitor();
      } catch (e) {
        console.warn('[Init] Network monitor failed:', e);
      }

      try {
        await getDeviceId();
      } catch (e) {
        console.warn('[Init] Device ID generation failed:', e);
      }

      try {
        await restoreSession();
      } catch (e) {
        console.warn('[Init] Session restore failed:', e);
      }

      setInitDone(true);
    };
    init();
    return () => { cleanup?.(); };
  }, []);

  const isReady = fontsLoaded && initDone && !authLoading;

  useEffect(() => {
    if (!isReady) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      // User is not authenticated but trying to access protected routes
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      // User is authenticated but trying to access auth screens
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, isReady, segments]);

  if (!isReady) {
    return (
      <>
        <StatusBar style="light" />
        <LoadingScreen />
      </>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen
          name="ride/[id]"
          options={{ animation: 'slide_from_bottom' }}
        />
        {/* v2 (V2-1): Instant booking modal */}
        <Stack.Screen
          name="instant-booking"
          options={{ animation: 'slide_from_bottom', presentation: 'modal' }}
        />
        <Stack.Screen name="vehicle-registration" />
        <Stack.Screen name="saved-locations" />
        <Stack.Screen name="ride-history" />
        <Stack.Screen name="report-user/[rideId]" />
      </Stack>
    </>
  );
}
