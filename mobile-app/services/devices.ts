/**
 * Device + FCM token registration. Mobile calls `upsertDevice` after auth + push
 * permission grant; calls `deleteDevice` on sign-out so the server stops pushing
 * to the unregistered device.
 */

import { apiClient } from './api';

export interface DeviceRecord {
  id: string;
  deviceFingerprint: string;
  platform: 'ios' | 'android' | 'web';
  fcmToken?: string | null;
  lastSeenAt: string;
}

export async function upsertDevice(payload: {
  deviceFingerprint: string;
  platform: 'ios' | 'android' | 'web';
  fcmToken?: string | null;
}): Promise<DeviceRecord> {
  const r = await apiClient.put('/api/me/devices', payload);
  return r.data as DeviceRecord;
}

export async function deleteDevice(deviceId: string): Promise<void> {
  await apiClient.delete(`/api/me/devices/${deviceId}`);
}
