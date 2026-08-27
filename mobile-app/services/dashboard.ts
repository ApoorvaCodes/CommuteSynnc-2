import type { DashboardPayload, HomePayload } from '../lib/types';
import { apiClient } from './api';

export async function getDashboard(): Promise<DashboardPayload> {
  const r = await apiClient.get('/api/dashboard');
  return r.data as DashboardPayload;
}

export async function getHome(): Promise<HomePayload> {
  const r = await apiClient.get('/api/home');
  return r.data as HomePayload;
}
