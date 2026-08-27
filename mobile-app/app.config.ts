/**
 * Dynamic Expo config. Reads EXPO_PUBLIC_API_BASE_URL from the environment
 * and exposes it via Constants.expoConfig.extra.apiBaseUrl so services/api.ts
 * can find the backend without bundling a hard-coded URL.
 *
 * Usage:
 *   EXPO_PUBLIC_API_BASE_URL=https://commutesync-backend.onrender.com npx expo start
 *
 * Defaults to http://localhost:5000 for local dev.
 */
import type { ExpoConfig } from 'expo/config';
import base from './app.json';

const expoBase = (base as { expo: ExpoConfig }).expo;

const apiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:5000';

const config: ExpoConfig = {
  ...expoBase,
  extra: {
    ...(expoBase.extra ?? {}),
    apiBaseUrl,
  },
};

export default config;
