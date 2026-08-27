import type { Location, SavedLocation, SavedLocationLabel } from '../lib/types';
import { apiClient } from './api';

export async function listSavedLocations(): Promise<SavedLocation[]> {
  const r = await apiClient.get('/api/me/saved-locations');
  return r.data as SavedLocation[];
}

export async function createSavedLocation(payload: {
  label: SavedLocationLabel;
  name: string;
  location: Location;
}): Promise<SavedLocation> {
  const r = await apiClient.post('/api/me/saved-locations', payload);
  return r.data as SavedLocation;
}

export async function updateSavedLocation(
  id: string,
  patch: {
    label?: SavedLocationLabel;
    name?: string;
    location?: Location;
  },
): Promise<SavedLocation> {
  const r = await apiClient.patch(`/api/me/saved-locations/${id}`, patch);
  return r.data as SavedLocation;
}

export async function deleteSavedLocation(id: string): Promise<void> {
  await apiClient.delete(`/api/me/saved-locations/${id}`);
}
