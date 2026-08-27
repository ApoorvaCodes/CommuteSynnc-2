/**
 * Vehicle service (ADR-14). Used by the vehicle-registration screen and the
 * 412 vehicle_required gate handler in the schedule create flow.
 */

import type { Vehicle, FuelType } from '../lib/types';
import { apiClient } from './api';

export async function getMyVehicle(): Promise<Vehicle | null> {
  const r = await apiClient.get('/api/me/vehicle');
  return (r.data ?? null) as Vehicle | null;
}

export async function upsertVehicle(payload: {
  fuelType: FuelType;
  seats?: number;
  make?: string | null;
  model?: string | null;
  registrationPlate?: string | null;
}): Promise<Vehicle> {
  const r = await apiClient.put('/api/me/vehicle', payload);
  return r.data as Vehicle;
}
