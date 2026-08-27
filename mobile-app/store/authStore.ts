/**
 * Auth Store — Zustand state management for authentication.
 *
 * Wires the axios interceptor (services/api.ts) to its own state so refresh-and-retry
 * works without a circular import. Also kicks Socket.IO connect/disconnect on
 * authentication transitions.
 */
import { create } from 'zustand';
import type { User, AuthTokens } from '../lib/types';
import { secureStorage } from '../lib/storage';
import { getDeviceId } from '../lib/deviceId';
import * as authService from '../services/auth';
import { configureAuthAccessors } from '../services/api';
import { connectRealtime, disconnectRealtime } from '../services/socketClient';

interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    department: string,
    phone?: string,
  ) => Promise<boolean>;
  verifyEmail: (code: string) => Promise<boolean>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  setTokens: (tokens: AuthTokens) => Promise<void>;
  clearError: () => void;
}

const TOKEN_KEY = 'commutesync_tokens';
const USER_KEY = 'commutesync_user';

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  tokens: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const deviceId = await getDeviceId();
      const { user, tokens } = await authService.login(email, password, deviceId);
      await secureStorage.set(TOKEN_KEY, JSON.stringify(tokens));
      await secureStorage.set(USER_KEY, JSON.stringify(user));
      set({ user, tokens, isAuthenticated: true, isLoading: false });
      void connectRealtime();
    } catch (err: any) {
      set({
        error: err?.message ?? 'Login failed',
        isLoading: false,
      });
    }
  },

  register: async (name, email, password, department, phone) => {
    set({ isLoading: true, error: null });
    try {
      const deviceId = await getDeviceId();
      const result = await authService.register(
        name,
        email,
        password,
        department,
        deviceId,
        phone,
      );
      set({ user: result.user, isLoading: false });
      return result.verificationSent;
    } catch (err: any) {
      set({ error: err?.message ?? 'Registration failed', isLoading: false });
      return false;
    }
  },

  verifyEmail: async () => {
    // Magic-link flow — verification happens server-side via the email link.
    // This stub remains so existing callers compile.
    return true;
  },

  logout: async () => {
    try {
      await authService.logout();
    } catch {
      // best-effort
    }
    disconnectRealtime();
    await secureStorage.remove(TOKEN_KEY);
    await secureStorage.remove(USER_KEY);
    set({ user: null, tokens: null, isAuthenticated: false, error: null });
  },

  restoreSession: async () => {
    try {
      const tokensRaw = await secureStorage.get(TOKEN_KEY);
      const userRaw = await secureStorage.get(USER_KEY);

      if (tokensRaw && userRaw) {
        const tokens: AuthTokens = JSON.parse(tokensRaw);
        const user: User = JSON.parse(userRaw);

        if (tokens.expiresAt > Date.now()) {
          set({ user, tokens, isAuthenticated: true, isLoading: false });
          void connectRealtime();
        } else {
          try {
            const deviceId = await getDeviceId();
            const newTokens = await authService.refreshAccessToken(
              tokens.refreshToken,
              deviceId,
            );
            await secureStorage.set(TOKEN_KEY, JSON.stringify(newTokens));
            set({ user, tokens: newTokens, isAuthenticated: true, isLoading: false });
            void connectRealtime();
          } catch {
            await secureStorage.remove(TOKEN_KEY);
            await secureStorage.remove(USER_KEY);
            set({ isLoading: false });
          }
        }
      } else {
        set({ isLoading: false });
      }
    } catch {
      set({ isLoading: false });
    }
  },

  setTokens: async (tokens) => {
    await secureStorage.set(TOKEN_KEY, JSON.stringify(tokens));
    set({ tokens });
  },

  clearError: () => set({ error: null }),
}));

// Wire the axios interceptor to this store. Done at module init so the first
// outbound request after sign-in already carries the bearer token.
configureAuthAccessors({
  getAccessToken: () => useAuthStore.getState().tokens?.accessToken ?? null,
  getRefreshToken: () => useAuthStore.getState().tokens?.refreshToken ?? null,
  onRefreshedTokens: async (next) => {
    await useAuthStore.getState().setTokens(next);
  },
  onAuthFailure: async () => {
    await useAuthStore.getState().logout();
  },
});
