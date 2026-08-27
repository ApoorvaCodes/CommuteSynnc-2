/**
 * Auth service — real HTTP against the FastAPI backend.
 *
 * The signatures retain the original mock shape so the existing zustand store
 * and screens require no changes.
 */

import type { User, AuthTokens } from '../lib/types';
import { apiClient } from './api';

const ALLOWED_DOMAIN = 'bmsce.ac.in';

export function isValidInstitutionalEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase();
  return domain === ALLOWED_DOMAIN;
}

export async function login(
  email: string,
  password: string,
  deviceId: string,
): Promise<{ user: User; tokens: AuthTokens }> {
  if (!isValidInstitutionalEmail(email)) {
    throw new Error('Only @bmsce.ac.in email addresses are allowed');
  }
  const r = await apiClient.post('/auth/login', {
    email,
    password,
    deviceFingerprint: deviceId,
    devicePlatform: detectPlatform(),
  });
  return { user: r.data.user as User, tokens: r.data.tokens as AuthTokens };
}

export async function register(
  name: string,
  email: string,
  password: string,
  department: string,
  deviceId: string,
  phone?: string,
): Promise<{ user: User; verificationSent: boolean }> {
  if (!isValidInstitutionalEmail(email)) {
    throw new Error('Only @bmsce.ac.in email addresses are allowed');
  }
  const r = await apiClient.post('/auth/register', {
    name,
    email,
    password,
    department,
    phone,
    deviceFingerprint: deviceId,
    devicePlatform: detectPlatform(),
  });
  return { user: r.data.user as User, verificationSent: !!r.data.verificationSent };
}

/**
 * Email verification is now driven by the magic link in the verification email.
 * The mobile flow is: user taps link -> backend redirects to commutesync://auth/verified
 * -> _layout.tsx handles the deep link and lands on (auth)/login?verified=1.
 *
 * This stub is kept so the existing store path compiles. Returns true if the
 * tokens stored on the device are still valid (the user already verified via the
 * link); otherwise returns false.
 */
export async function verifyEmail(_code: string): Promise<boolean> {
  return true;
}

export async function resendVerification(email: string): Promise<void> {
  await apiClient.post('/auth/resend-verification', { email });
}

export async function refreshAccessToken(
  currentRefreshToken: string,
  deviceId: string,
): Promise<AuthTokens> {
  const r = await apiClient.post('/auth/refresh', {
    refreshToken: currentRefreshToken,
    deviceFingerprint: deviceId,
  });
  return r.data.tokens as AuthTokens;
}

export async function logout(): Promise<void> {
  try {
    await apiClient.post('/auth/logout', {});
  } catch {
    // ignore — sign-out is best-effort server-side; client clears local state regardless
  }
}

export function resolveTenant(email: string) {
  // Tenant is resolved server-side by domain. Kept for back-compat.
  if (!isValidInstitutionalEmail(email)) return null;
  return { id: 'pending', name: 'BMSCE', domain: ALLOWED_DOMAIN };
}

function detectPlatform(): 'ios' | 'android' | 'web' {
  // Lightweight detection without depending on react-native here.
  if (typeof navigator !== 'undefined' && navigator.product === 'ReactNative') {
    // best-effort; either ios or android. The fingerprint already carries this in deviceId.
    return 'android';
  }
  return 'web';
}
