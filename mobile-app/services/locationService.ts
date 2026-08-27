/**
 * Location services — two distinct concerns share this file:
 *
 *  1. Place autocomplete (`searchLocations`) — calls the backend Places proxy
 *     which fans out to Google Places / Mappls.
 *  2. Place details (`getPlaceDetails`) — resolves placeId to lat/lng via
 *     backend proxy to Google Places Details API.
 *  3. Live ride location ingest (`postLocationBatch`) — POSTs a batch to the
 *     backend so the server-side throttle + Socket.IO fanout can run.
 */

import type { Location, PlaceSuggestion } from '../lib/types';
import { apiClient } from './api';

// ── Place autocomplete ─────────────────────────────────

export interface LocationSuggestion {
  placeId: string;
  placeName: string;
  placeAddress: string;
  latitude: number;
  longitude: number;
}

function toSuggestion(p: PlaceSuggestion): LocationSuggestion | null {
  if (!p.id || !p.text) return null;
  return {
    placeId: p.id,
    placeName: p.structured?.main ?? p.text,
    placeAddress: p.structured?.secondary ?? p.text,
    // Coordinates are resolved on selection via getPlaceDetails()
    latitude: 0,
    longitude: 0,
  };
}

export async function searchLocations(query: string): Promise<LocationSuggestion[]> {
  if (!query || query.trim().length < 2) return [];
  try {
    const r = await apiClient.get('/api/places/search', { params: { q: query.trim() } });
    const items = (r.data as PlaceSuggestion[])
      .map(toSuggestion)
      .filter((x): x is LocationSuggestion => x !== null);
    return items.slice(0, 5);
  } catch {
    return [];
  }
}

// ── Place details (resolve placeId → coordinates) ──────

export interface PlaceDetail {
  latitude: number;
  longitude: number;
  address: string;
  shortName: string;
}

export async function getPlaceDetails(placeId: string): Promise<PlaceDetail | null> {
  try {
    const r = await apiClient.get(`/api/places/${placeId}/details`);
    return r.data as PlaceDetail;
  } catch {
    return null;
  }
}

export async function suggestionToLocation(s: LocationSuggestion): Promise<Location> {
  // Try to resolve real coordinates from the backend
  const details = await getPlaceDetails(s.placeId);
  if (details && (details.latitude !== 0 || details.longitude !== 0)) {
    return {
      latitude: details.latitude,
      longitude: details.longitude,
      address: details.address || s.placeAddress,
      shortName: details.shortName || s.placeName,
    };
  }
  // Fallback: use the suggestion text without coordinates
  return {
    latitude: s.latitude,
    longitude: s.longitude,
    address: s.placeAddress,
    shortName: s.placeName,
  };
}

// ── Live ride location ingest ──────────────────────────

export interface LocationPoint {
  lat: number;
  lng: number;
  sequence: number;
  recordedAt: string; // ISO timestamp
}

export async function postLocationBatch(
  rideId: string,
  points: LocationPoint[],
): Promise<void> {
  if (points.length === 0) return;
  await apiClient.post(`/api/rides/${rideId}/location`, { points });
}
