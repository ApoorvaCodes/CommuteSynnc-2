import type { Report, ReportCategory } from '../lib/types';
import { apiClient } from './api';

export async function reportUser(payload: {
  targetUserId: string;
  rideId?: string | null;
  category: ReportCategory;
  description?: string | null;
}): Promise<Report> {
  const r = await apiClient.post('/api/reports', payload);
  return r.data as Report;
}
