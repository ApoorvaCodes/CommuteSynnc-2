/**
 * Instant Booking Store — Zustand state for "Book Now" flow (v2 — V2-1)
 *
 * Features:
 *  - Create instant booking with countdown timer
 *  - Auto-expire after 5 minutes
 *  - Cancel active booking
 *  - Simulate match discovery
 *  - Offline mutation queue (WAL) support
 */
import { create } from 'zustand';
import type { InstantBooking, Location, RidePreferences } from '../lib/types';
import * as instantBookingService from '../services/instantBooking';
import { addToWal } from '../lib/syncManager';
import { getIsConnected } from '../lib/networkMonitor';
import { generateIdempotencyKey } from '../lib/idempotency';
import { v4 as uuidv4 } from 'uuid';

interface InstantBookingState {
  activeBooking: InstantBooking | null;
  timeRemaining: number; // seconds until expiry
  isLoading: boolean;
  error: string | null;

  // Actions
  createBooking: (
    destination: Location,
    pickup: Location,
    stop?: Location,
    preferences?: RidePreferences
  ) => Promise<void>;
  cancelBooking: () => Promise<void>;
  tick: () => void; // called every second by interval
  clearError: () => void;
  reset: () => void;
}

const DEFAULT_PREFS: RidePreferences = {
  womenOnly: false,
  quietRide: false,
  musicOk: true,
  maxDetourMinutes: 10,
};

const EXPIRY_SECONDS = 5 * 60; // 5 minutes

export const useInstantBookingStore = create<InstantBookingState>((set, get) => ({
  activeBooking: null,
  timeRemaining: 0,
  isLoading: false,
  error: null,

  createBooking: async (destination, pickup, stop, preferences) => {
    set({ isLoading: true, error: null });
    const idempotencyKey = generateIdempotencyKey();

    if (getIsConnected()) {
      try {
        const booking = await instantBookingService.createInstantBooking({
          destination,
          pickup,
          stop,
          preferences: preferences ?? DEFAULT_PREFS,
        });

        set({
          activeBooking: booking,
          timeRemaining: EXPIRY_SECONDS,
          isLoading: false,
        });

        // Simulate a match after 8–15 seconds (mock behavior)
        const matchDelay = 8000 + Math.random() * 7000;
        setTimeout(async () => {
          const current = get().activeBooking;
          if (current && current.status === 'SEARCHING') {
            const matched = await instantBookingService.simulateMatchFound(current.id);
            if (matched) {
              set({ activeBooking: matched });
            }
          }
        }, matchDelay);
      } catch (err: any) {
        set({ error: err.message ?? 'Failed to create booking', isLoading: false });
      }
    } else {
      // Optimistic UI + queue for offline sync
      const now = new Date();
      const optimistic: InstantBooking = {
        id: `local-instant-${uuidv4().substring(0, 8)}`,
        tenantId: 'tenant-bmsce-001',
        userId: 'user-001',
        bookingType: 'INSTANT',
        destination,
        pickup,
        stop,
        requestedAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + EXPIRY_SECONDS * 1000).toISOString(),
        status: 'SEARCHING',
        preferences: preferences ?? DEFAULT_PREFS,
        version: 0,
        createdAt: now.toISOString(),
      };

      set({
        activeBooking: optimistic,
        timeRemaining: EXPIRY_SECONDS,
        isLoading: false,
      });

      await addToWal({
        id: uuidv4(),
        type: 'instant_booking_create',
        idempotencyKey,
        payload: { destination, pickup, stop, preferences: preferences ?? DEFAULT_PREFS } as unknown as Record<string, unknown>,
        createdAt: now.toISOString(),
        retryCount: 0,
      });
    }
  },

  cancelBooking: async () => {
    const { activeBooking } = get();
    if (!activeBooking) return;

    set({ isLoading: true, error: null });

    if (getIsConnected()) {
      try {
        await instantBookingService.cancelInstantBooking(activeBooking.id);
        set({
          activeBooking: { ...activeBooking, status: 'CANCELLED' },
          timeRemaining: 0,
          isLoading: false,
        });
      } catch (err: any) {
        set({ error: err.message, isLoading: false });
      }
    } else {
      // Optimistic cancel + queue
      set({
        activeBooking: { ...activeBooking, status: 'CANCELLED' },
        timeRemaining: 0,
        isLoading: false,
      });

      await addToWal({
        id: uuidv4(),
        type: 'instant_booking_cancel',
        idempotencyKey: generateIdempotencyKey(),
        payload: { bookingId: activeBooking.id },
        createdAt: new Date().toISOString(),
        retryCount: 0,
      });
    }
  },

  tick: () => {
    const { timeRemaining, activeBooking } = get();
    if (timeRemaining <= 0 || !activeBooking) return;

    const newTime = timeRemaining - 1;
    if (newTime <= 0 && activeBooking.status === 'SEARCHING') {
      // Auto-expire
      set({
        timeRemaining: 0,
        activeBooking: { ...activeBooking, status: 'EXPIRED' },
      });
    } else {
      set({ timeRemaining: newTime });
    }
  },

  clearError: () => set({ error: null }),

  reset: () =>
    set({
      activeBooking: null,
      timeRemaining: 0,
      isLoading: false,
      error: null,
    }),
}));
