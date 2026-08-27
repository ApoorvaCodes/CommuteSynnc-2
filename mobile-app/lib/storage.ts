/**
 * Secure Storage wrapper
 * Uses expo-secure-store for sensitive data (tokens, device ID)
 * Falls back to AsyncStorage for non-sensitive data
 */
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── Secure storage (encrypted) ─────────────────────────
export const secureStorage = {
  async get(key: string): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      // Fallback: try AsyncStorage if SecureStore is unavailable
      try {
        return await AsyncStorage.getItem(`__secure_${key}`);
      } catch {
        return null;
      }
    }
  },

  async set(key: string, value: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // Fallback: store in AsyncStorage if SecureStore is unavailable (e.g. web)
      await AsyncStorage.setItem(`__secure_${key}`, value);
    }
  },

  async remove(key: string): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      await AsyncStorage.removeItem(`__secure_${key}`);
    }
  },
};

// ── Regular storage (for offline cache / non-sensitive) ─
export const appStorage = {
  async get<T = string>(key: string): Promise<T | null> {
    try {
      const raw = await AsyncStorage.getItem(key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async set(key: string, value: unknown): Promise<void> {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  },

  async remove(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
  },

  async clear(): Promise<void> {
    await AsyncStorage.clear();
  },
};
