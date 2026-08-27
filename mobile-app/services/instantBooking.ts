/**
 * Instant booking service — real HTTP. The 5-min expiry is server-enforced via
 * an arq deferred job; the mobile mock 8-15s simulator is gone.
 */

import type { InstantBooking, Location, RidePreferences } from '../lib/types';
import { apiClient } from './api';

export interface CreateInstantBookingInput {
  destination: Location;
  pickup: Location;
  stop?: Location;
  preferences: RidePreferences;
}

function backendToFrontend(b: any): InstantBooking {
  return {
    id: b.id,
    tenantId: b.tenantId,
    userId: b.userId,
    bookingType: 'INSTANT',
    destination: b.destination,
    pickup: b.origin,
    stop: undefined,
    requestedAt: b.createdAt,
    expiresAt: b.expiresAt,
    status: b.status,
    preferences: {
      womenOnly: false,
      quietRide: false,
      musicOk: true,
      maxDetourMinutes: 10,
    },
    matchId: b.matchedRideId ?? undefined,
    version: b.version,
    createdAt: b.createdAt,
  };
}

export async function createInstantBooking(
  input: CreateInstantBookingInput,
): Promise<InstantBooking> {
  const r = await apiClient.post('/api/instant-bookings', {
    origin: input.pickup,
    destination: input.destination,
  });
  return backendToFrontend(r.data);
}

export async function getActiveInstantBooking(): Promise<InstantBooking | null> {
  const r = await apiClient.get('/api/instant-bookings/active');
  if (!r.data) return null;
  return backendToFrontend(r.data);
}

export async function cancelInstantBooking(id: string): Promise<void> {
  await apiClient.post(`/api/instant-bookings/${id}/cancel`);
}

/**
 * Removed: the mock `simulateMatchFound` helper. Real fanout arrives via the
 * `match:found` Socket.IO event — see services/socketClient.ts.
 */
