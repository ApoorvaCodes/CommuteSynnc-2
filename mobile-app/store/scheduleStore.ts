/**
 * Schedule Store — State management with offline support
 *
 * Features:
 *  - Local cache of schedules
 *  - Offline mutation queue (WAL)
 *  - Version tracking per schedule
 *  - Optimistic UI updates
 */
import { create } from 'zustand';
import type { Schedule } from '../lib/types';
import * as scheduleService from '../services/schedules';
import type { CreateScheduleInput, UpdateScheduleInput } from '../services/schedules';
import { addToWal } from '../lib/syncManager';
import { getIsConnected } from '../lib/networkMonitor';
import { generateIdempotencyKey } from '../lib/idempotency';
import { v4 as uuidv4 } from 'uuid';

interface ScheduleState {
  schedules: Schedule[];
  isLoading: boolean;
  error: string | null;
  /** When the backend rejects schedule create with 412 vehicle_required, the
   * caller can read this code and route to /vehicle-registration. Cleared on
   * the next successful mutation. */
  errorCode: string | null;

  fetch: () => Promise<void>;
  create: (input: CreateScheduleInput) => Promise<void>;
  update: (input: UpdateScheduleInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  clearError: () => void;
}

export const useScheduleStore = create<ScheduleState>((set, get) => ({
  schedules: [],
  isLoading: false,
  error: null,
  errorCode: null,

  fetch: async () => {
    set({ isLoading: true, error: null, errorCode: null });
    try {
      const data = await scheduleService.getSchedules();
      set({ schedules: data, isLoading: false });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  create: async (input) => {
    set({ isLoading: true, error: null, errorCode: null });
    const idempotencyKey = generateIdempotencyKey();

    if (getIsConnected()) {
      try {
        const created = await scheduleService.createSchedule(input);
        set((s) => ({
          schedules: [...s.schedules, created],
          isLoading: false,
        }));
      } catch (err: any) {
        set({ error: err.message, errorCode: err.code ?? null, isLoading: false });
      }
    } else {
      // Optimistic UI + queue for offline sync
      const optimistic: Schedule = {
        id: `local-${uuidv4().substring(0, 8)}`,
        tenantId: 'tenant-bmsce-001',
        userId: 'user-001',
        dayOfWeek: input.dayOfWeek,
        departureTime: input.departureTime,
        origin: input.origin,
        destination: input.destination,
        label: input.label,
        isActive: true,
        version: 0,
        preferences: input.preferences,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      set((s) => ({
        schedules: [...s.schedules, optimistic],
        isLoading: false,
      }));

      await addToWal({
        id: uuidv4(),
        type: 'schedule_create',
        idempotencyKey,
        payload: input as unknown as Record<string, unknown>,
        createdAt: new Date().toISOString(),
        retryCount: 0,
      });
    }
  },

  update: async (input) => {
    set({ isLoading: true, error: null });

    if (getIsConnected()) {
      try {
        const updated = await scheduleService.updateSchedule(input);
        set((s) => ({
          schedules: s.schedules.map((sched) =>
            sched.id === updated.id ? updated : sched
          ),
          isLoading: false,
        }));
      } catch (err: any) {
        if (err.status === 409) {
          // Conflict — update with server state
          set((s) => ({
            schedules: s.schedules.map((sched) =>
              sched.id === input.id ? err.serverState : sched
            ),
            error: 'Your schedule was updated elsewhere. Showing latest version.',
            isLoading: false,
          }));
        } else {
          set({ error: err.message, isLoading: false });
        }
      }
    } else {
      // Queue for offline sync
      const idempotencyKey = generateIdempotencyKey();
      await addToWal({
        id: uuidv4(),
        type: 'schedule_update',
        idempotencyKey,
        payload: input as unknown as Record<string, unknown>,
        entityVersion: input.version,
        createdAt: new Date().toISOString(),
        retryCount: 0,
      });
      set({ isLoading: false });
    }
  },

  remove: async (id) => {
    set({ isLoading: true, error: null });

    if (getIsConnected()) {
      try {
        await scheduleService.deleteSchedule(id);
        set((s) => ({
          schedules: s.schedules.filter((sched) => sched.id !== id),
          isLoading: false,
        }));
      } catch (err: any) {
        set({ error: err.message, isLoading: false });
      }
    } else {
      // Optimistic remove + queue
      set((s) => ({
        schedules: s.schedules.filter((sched) => sched.id !== id),
        isLoading: false,
      }));

      await addToWal({
        id: uuidv4(),
        type: 'schedule_delete',
        idempotencyKey: generateIdempotencyKey(),
        payload: { scheduleId: id },
        createdAt: new Date().toISOString(),
        retryCount: 0,
      });
    }
  },

  clearError: () => set({ error: null, errorCode: null }),
}));
