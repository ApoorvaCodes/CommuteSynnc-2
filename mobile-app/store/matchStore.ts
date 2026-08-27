/**
 * Match Store — State management for ride matches
 */
import { create } from 'zustand';
import type { Match } from '../lib/types';
import * as matchService from '../services/matches';
import { addToWal } from '../lib/syncManager';
import { getIsConnected } from '../lib/networkMonitor';
import { generateIdempotencyKey } from '../lib/idempotency';
import { v4 as uuidv4 } from 'uuid';

interface MatchState {
  matches: Match[];
  isLoading: boolean;
  error: string | null;
  conflictMessage: string | null;

  fetch: () => Promise<void>;
  confirm: (matchId: string, version: number) => Promise<void>;
  decline: (matchId: string) => Promise<void>;
  clearError: () => void;
  clearConflict: () => void;
}

export const useMatchStore = create<MatchState>((set, get) => ({
  matches: [],
  isLoading: false,
  error: null,
  conflictMessage: null,

  fetch: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await matchService.getMatches();
      set({ matches: data, isLoading: false });
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  confirm: async (matchId, version) => {
    set({ isLoading: true, error: null, conflictMessage: null });

    if (getIsConnected()) {
      try {
        const confirmed = await matchService.confirmMatch(matchId, version);
        set((s) => ({
          matches: s.matches.map((m) => (m.id === matchId ? confirmed : m)),
          isLoading: false,
        }));
      } catch (err: any) {
        if (err.status === 409) {
          set((s) => ({
            matches: s.matches.map((m) =>
              m.id === matchId ? (err.serverState as Match) : m
            ),
            conflictMessage: 'This ride is no longer available. Looking for new matches...',
            isLoading: false,
          }));
        } else {
          set({ error: err.message, isLoading: false });
        }
      }
    } else {
      // Optimistic confirm + queue
      set((s) => ({
        matches: s.matches.map((m) =>
          m.id === matchId ? { ...m, status: 'CONFIRMED' as const } : m
        ),
        isLoading: false,
      }));

      await addToWal({
        id: uuidv4(),
        type: 'ride_confirm',
        idempotencyKey: generateIdempotencyKey(),
        payload: { matchId, version },
        entityVersion: version,
        createdAt: new Date().toISOString(),
        retryCount: 0,
      });
    }
  },

  decline: async (matchId) => {
    set({ isLoading: true, error: null });
    try {
      const declined = await matchService.declineMatch(matchId);
      set((s) => ({
        matches: s.matches.map((m) => (m.id === matchId ? declined : m)),
        isLoading: false,
      }));
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  clearError: () => set({ error: null }),
  clearConflict: () => set({ conflictMessage: null }),
}));
