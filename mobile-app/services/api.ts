/**
 * API Client — real axios instance against the FastAPI backend.
 *
 * Responsibilities:
 *  - Inject Authorization, X-Correlation-Id, X-Device-Id, Idempotency-Key headers.
 *  - Refresh-and-retry once on 401.
 *  - Flatten the backend's `{ code, message, serverState? }` envelope onto the
 *    rejected Error so callers can `e.code` / `e.serverState` directly.
 */

import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from 'axios';
import Constants from 'expo-constants';
import { v4 as uuidv4 } from 'uuid';

import { getCachedDeviceId } from '../lib/deviceId';
import { generateIdempotencyKey } from '../lib/idempotency';

type Extra = { apiBaseUrl?: string };
const baseURL =
  (Constants.expoConfig?.extra as Extra | undefined)?.apiBaseUrl ??
  'http://localhost:5000';

export const apiClient: AxiosInstance = axios.create({
  baseURL,
  timeout: 15000,
});

// ── Auth token plumbing ─────────────────────────────────
// Set by store/authStore on login/refresh/logout; kept out of zustand here to
// avoid a circular import (authStore imports services/auth which imports this).
let getAccessToken: () => string | null = () => null;
let getRefreshToken: () => string | null = () => null;
let onRefreshedTokens:
  | ((tokens: { accessToken: string; refreshToken: string; expiresAt: number }) => Promise<void>)
  | null = null;
let onAuthFailure: (() => Promise<void>) | null = null;

export function configureAuthAccessors(opts: {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  onRefreshedTokens: (
    tokens: { accessToken: string; refreshToken: string; expiresAt: number },
  ) => Promise<void>;
  onAuthFailure: () => Promise<void>;
}): void {
  getAccessToken = opts.getAccessToken;
  getRefreshToken = opts.getRefreshToken;
  onRefreshedTokens = opts.onRefreshedTokens;
  onAuthFailure = opts.onAuthFailure;
}

// ── Request interceptor ─────────────────────────────────

const MUTATING = new Set(['post', 'put', 'patch', 'delete']);

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const headers = config.headers!;
  if (!headers['X-Correlation-Id']) headers['X-Correlation-Id'] = uuidv4();
  headers['X-Request-Timestamp'] = String(Date.now());

  const deviceId = getCachedDeviceId();
  if (deviceId) headers['X-Device-Id'] = deviceId;

  const token = getAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const method = (config.method ?? 'get').toLowerCase();
  if (MUTATING.has(method) && !headers['Idempotency-Key']) {
    headers['Idempotency-Key'] = generateIdempotencyKey();
  }
  return config;
});

// ── Response interceptor ─────────────────────────────────

let refreshing: Promise<string | null> | null = null;

async function performRefresh(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  const deviceId = getCachedDeviceId();
  if (!refreshToken || !deviceId) return null;
  try {
    const r = await axios.post(
      `${baseURL}/auth/refresh`,
      { refreshToken, deviceFingerprint: deviceId },
      { timeout: 10000 },
    );
    const next = r.data?.tokens;
    if (next?.accessToken && onRefreshedTokens) {
      await onRefreshedTokens(next);
      return next.accessToken;
    }
  } catch {
    // fall through
  }
  if (onAuthFailure) await onAuthFailure();
  return null;
}

apiClient.interceptors.response.use(
  (res) => res,
  async (err: AxiosError<any>) => {
    const original = err.config as
      | (AxiosRequestConfig & { _retry?: boolean })
      | undefined;
    const status = err.response?.status;

    // 401 -> refresh once and retry.
    if (status === 401 && original && !original._retry) {
      original._retry = true;
      if (!refreshing) refreshing = performRefresh();
      const newToken = await refreshing;
      refreshing = null;
      if (newToken) {
        original.headers = original.headers ?? {};
        (original.headers as any)['Authorization'] = `Bearer ${newToken}`;
        return apiClient.request(original);
      }
    }

    // Flatten the FastAPI error envelope.
    const data = err.response?.data;
    if (data && typeof data === 'object') {
      const wrapped: any = new Error(data.message || err.message || 'Request failed');
      wrapped.status = status;
      wrapped.code = data.code;
      if (data.serverState) wrapped.serverState = data.serverState;
      if (data.errors) wrapped.errors = data.errors;
      return Promise.reject(wrapped);
    }
    return Promise.reject(err);
  },
);

// ── Convenience wrappers (preserve the legacy `api.get/post/put/delete` shape) ──

export const api = {
  get: <T = unknown>(url: string, config?: AxiosRequestConfig) =>
    apiClient.get<T>(url, config).then((r) => ({ status: r.status, data: r.data, headers: r.headers })),
  post: <T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    apiClient
      .post<T>(url, body, config)
      .then((r) => ({ status: r.status, data: r.data, headers: r.headers })),
  put: <T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    apiClient
      .put<T>(url, body, config)
      .then((r) => ({ status: r.status, data: r.data, headers: r.headers })),
  patch: <T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    apiClient
      .patch<T>(url, body, config)
      .then((r) => ({ status: r.status, data: r.data, headers: r.headers })),
  delete: <T = unknown>(url: string, config?: AxiosRequestConfig) =>
    apiClient
      .delete<T>(url, config)
      .then((r) => ({ status: r.status, data: r.data, headers: r.headers })),
};

export { baseURL };
