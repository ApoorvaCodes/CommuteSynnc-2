/**
 * Ride service — real HTTP. Adds the start/complete/cancel + ratings calls the
 * backend exposes, keeps the original list/get/cancel surface for back-compat.
 */

import type { Rating, Ride, RideExt } from '../lib/types';
import { apiClient } from './api';

export async function getRides(cursor?: string, limit = 20): Promise<{
  items: RideExt[];
  nextCursor: string | null;
}> {
  const r = await apiClient.get('/api/rides', { params: { cursor, limit } });
  return r.data as { items: RideExt[]; nextCursor: string | null };
}

export async function getActiveRide(): Promise<RideExt | null> {
  const r = await apiClient.get('/api/rides/active');
  return r.data as RideExt | null;
}

export async function getRide(rideId: string): Promise<RideExt | null> {
  try {
    const r = await apiClient.get(`/api/rides/${rideId}`);
    return r.data as RideExt;
  } catch (e: any) {
    if (e?.status === 404) return null;
    throw e;
  }
}

export async function startRide(rideId: string): Promise<RideExt> {
  const r = await apiClient.post(`/api/rides/${rideId}/start`);
  return r.data as RideExt;
}

export async function completeRide(
  rideId: string,
  payload: { distanceKm: number; occupancy: number },
): Promise<RideExt> {
  const r = await apiClient.post(`/api/rides/${rideId}/complete`, payload);
  return r.data as RideExt;
}

export async function cancelRide(rideId: string): Promise<RideExt> {
  const r = await apiClient.post(`/api/rides/${rideId}/cancel`);
  return r.data as RideExt;
}

export async function rateRide(
  rideId: string,
  payload: { stars: number; text?: string },
): Promise<Rating> {
  const r = await apiClient.post(`/api/rides/${rideId}/ratings`, payload);
  return r.data as Rating;
}
