/**
 * Schedule service — real HTTP. Maps backend `daysOfWeek` to existing `dayOfWeek`
 * field so consumer screens stay unchanged.
 */

import type { DayOfWeek, Location, RidePreferences, Schedule } from '../lib/types';
import { apiClient } from './api';

export interface CreateScheduleInput {
  dayOfWeek: DayOfWeek[];
  departureTime: string;
  origin: Location;
  destination: Location;
  label?: string;
  preferences: RidePreferences;
  role?: 'DRIVER' | 'RIDER';
}

export interface UpdateScheduleInput {
  id: string;
  version: number;
  dayOfWeek?: DayOfWeek[];
  departureTime?: string;
  origin?: Location;
  destination?: Location;
  label?: string;
  preferences?: RidePreferences;
  role?: 'DRIVER' | 'RIDER';
}

function backendToFrontend(s: any): Schedule {
  const days = (s.daysOfWeek ?? s.dayOfWeek ?? []) as DayOfWeek[];
  const origin = s.origin ?? {};
  const destination = s.destination ?? {};
  return {
    id: s.id,
    tenantId: s.tenantId,
    userId: s.userId,
    dayOfWeek: days,
    daysOfWeek: days,
    role: s.role,
    departureTime: s.departureTime,
    origin: {
      ...origin,
      shortName: origin.shortName || origin.address || '',
    },
    destination: {
      ...destination,
      shortName: destination.shortName || destination.address || '',
    },
    label: s.label,
    isActive: s.isActive,
    version: s.version,
    preferences:
      s.preferences ?? {
        womenOnly: false,
        quietRide: false,
        musicOk: false,
        maxDetourMinutes: 10,
      },
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export async function getSchedules(): Promise<Schedule[]> {
  const r = await apiClient.get('/api/schedules');
  return (r.data as any[]).map(backendToFrontend);
}

export async function createSchedule(input: CreateScheduleInput): Promise<Schedule> {
  const body = {
    role: input.role ?? 'RIDER',
    origin: input.origin,
    destination: input.destination,
    departureTime: input.departureTime,
    daysOfWeek: input.dayOfWeek,
    preferences: input.preferences,
  };
  const r = await apiClient.post('/api/schedules', body);
  return backendToFrontend(r.data);
}

export async function updateSchedule(input: UpdateScheduleInput): Promise<Schedule> {
  const body: Record<string, unknown> = { version: input.version };
  if (input.role) body.role = input.role;
  if (input.origin) body.origin = input.origin;
  if (input.destination) body.destination = input.destination;
  if (input.departureTime) body.departureTime = input.departureTime;
  if (input.dayOfWeek) body.daysOfWeek = input.dayOfWeek;
  if (input.preferences) body.preferences = input.preferences;

  const r = await apiClient.patch(`/api/schedules/${input.id}`, body);
  return backendToFrontend(r.data);
}

export async function deleteSchedule(id: string): Promise<void> {
  await apiClient.delete(`/api/schedules/${id}`);
}
