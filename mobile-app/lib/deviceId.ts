/**
 * Device fingerprint generation
 * Creates a stable device ID from:
 *  - OS name + version
 *  - Device model
 *  - Unique app-install UUID (persisted in secure storage)
 *
 * Per Section 14 (Security & Trust Model):
 *  "On first login, the mobile app generates a stable device ID
 *   stored in secure storage. This fingerprint is included as a
 *   claim in the JWT."
 */
import * as Device from 'expo-device';
import { secureStorage } from './storage';
function generateFallbackUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

const DEVICE_ID_KEY = 'commutesync_device_id';

let cachedDeviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;

  // Check if we already generated one for this install
  const stored = await secureStorage.get(DEVICE_ID_KEY);
  if (stored) {
    cachedDeviceId = stored;
    return stored;
  }

  // Generate new device fingerprint
  const installUUID = generateFallbackUUID();
  const components = [
    Device.osName ?? 'unknown_os',
    Device.osVersion ?? 'unknown_ver',
    Device.modelName ?? 'unknown_model',
    Device.brand ?? 'unknown_brand',
    installUUID,
  ];

  const deviceId = components.join('::');
  await secureStorage.set(DEVICE_ID_KEY, deviceId);
  cachedDeviceId = deviceId;
  return deviceId;
}

export function getCachedDeviceId(): string | null {
  return cachedDeviceId;
}
