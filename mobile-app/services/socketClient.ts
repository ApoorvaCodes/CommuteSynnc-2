/**
 * Socket.IO client (mvp-fastapi.md §16.1).
 *
 * Drop-in replacement for the SignalR client described in mvp.md — same exported
 * function names, same handler-registration pattern, identical store call sites.
 */

import { io, type Socket } from 'socket.io-client';
import Constants from 'expo-constants';

import { useAuthStore } from '../store/authStore';

type Extra = { apiBaseUrl?: string };
const baseURL =
  (Constants.expoConfig?.extra as Extra | undefined)?.apiBaseUrl ??
  'http://localhost:5000';

let socket: Socket | null = null;

type LocationHandler = (data: {
  rideId: string;
  lat: number;
  lng: number;
  sequence: number;
  recordedAt: string;
}) => void;
type StatusHandler = (data: {
  rideId: string;
  status: string;
  version: number;
}) => void;
type MatchHandler = (data: { matchId: string }) => void;
type SnapshotHandler = (data: {
  rideId: string;
  status: string;
  version: number;
}) => void;

const locationHandlers: LocationHandler[] = [];
const statusHandlers: StatusHandler[] = [];
const matchHandlers: MatchHandler[] = [];
const snapshotHandlers: SnapshotHandler[] = [];

const lastSequenceByRide = new Map<string, number>();
const joinedRides = new Set<string>();

let unsubscribeAuth: (() => void) | null = null;

export async function connectRealtime(): Promise<() => void> {
  if (socket?.connected) return () => disconnectRealtime();

  const tokens = useAuthStore.getState().tokens;
  if (!tokens) return () => {};

  socket = io(baseURL, {
    path: '/socket.io',
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
    randomizationFactor: 0.5,
    timeout: 15000,
    auth: { token: tokens.accessToken },
  });

  socket.on('connect_error', (err) => console.warn('[socket] error', err.message));

  socket.on('location:update', (d: any) => {
    lastSequenceByRide.set(
      d.rideId,
      Math.max(lastSequenceByRide.get(d.rideId) ?? 0, d.sequence),
    );
    locationHandlers.forEach((h) => h(d));
  });
  socket.on('ride:status', (d: any) => statusHandlers.forEach((h) => h(d)));
  socket.on('match:found', (d: any) => matchHandlers.forEach((h) => h(d)));
  socket.on('ride:snapshot', (d: any) =>
    snapshotHandlers.forEach((h) => h(d)),
  );

  socket.on('connect', () => {
    for (const rideId of joinedRides) {
      socket!.emit('join_ride', { rideId });
      const lastSequence = lastSequenceByRide.get(rideId) ?? 0;
      socket!.emit('request_gap_fill', { rideId, lastSequence });
    }
  });

  // Reconnect with the new access token whenever the auth store rotates one.
  unsubscribeAuth?.();
  unsubscribeAuth = useAuthStore.subscribe((s, prev) => {
    const next = s.tokens?.accessToken;
    const previous = prev.tokens?.accessToken;
    if (next && next !== previous && socket?.connected) {
      socket.disconnect();
      socket = null;
      void connectRealtime();
    }
  });

  return disconnectRealtime;
}

export function disconnectRealtime(): void {
  unsubscribeAuth?.();
  unsubscribeAuth = null;
  socket?.disconnect();
  socket = null;
}

export async function joinRide(
  rideId: string,
): Promise<{ ok: boolean; code?: string }> {
  if (!socket) await connectRealtime();
  joinedRides.add(rideId);
  return new Promise((resolve) =>
    socket!.emit('join_ride', { rideId }, resolve as any),
  );
}

export async function leaveRide(rideId: string): Promise<void> {
  joinedRides.delete(rideId);
  lastSequenceByRide.delete(rideId);
  if (!socket) return;
  socket.emit('leave_ride', { rideId });
}

export const onLocationUpdate = (h: LocationHandler) => {
  locationHandlers.push(h);
  return () => { locationHandlers.splice(locationHandlers.indexOf(h), 1); };
};
export const onRideStatusChanged = (h: StatusHandler) => {
  statusHandlers.push(h);
  return () => { statusHandlers.splice(statusHandlers.indexOf(h), 1); };
};
export const onMatchFound = (h: MatchHandler) => {
  matchHandlers.push(h);
  return () => { matchHandlers.splice(matchHandlers.indexOf(h), 1); };
};
export const onRideSnapshot = (h: SnapshotHandler) => {
  snapshotHandlers.push(h);
  return () => { snapshotHandlers.splice(snapshotHandlers.indexOf(h), 1); };
};
