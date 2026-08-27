/**
 * Match service — real HTTP. Optimistic-concurrency violations come back as
 * thrown errors with `e.code === 'version_mismatch'` and `e.serverState`.
 */

import type { Match } from '../lib/types';
import { apiClient } from './api';

export async function getMatches(): Promise<Match[]> {
  const r = await apiClient.get('/api/matches');
  return r.data as Match[];
}

export async function confirmMatch(matchId: string, version: number): Promise<Match> {
  const r = await apiClient.post(`/api/matches/${matchId}/confirm`, { version });
  return r.data as Match;
}

export async function declineMatch(matchId: string): Promise<Match> {
  const r = await apiClient.post(`/api/matches/${matchId}/decline`);
  return r.data as Match;
}

/**
 * The backend has no per-match GET; the UI usually has the match in hand from
 * `/api/matches`. Kept as a list-and-find for back-compat.
 */
export async function getMatch(matchId: string): Promise<Match | null> {
  const all = await getMatches();
  return all.find((m) => m.id === matchId) ?? null;
}
