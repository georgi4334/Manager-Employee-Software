import type { DashboardLayout, DashboardSpan, DashboardWidget } from '@intime/contracts';
import { apiRequest } from '@/shared/api/client';

export const dashboardKeys = { layout: ['dashboard', 'layout'] as const };

export const fetchLayout = () => apiRequest<DashboardLayout>('/dashboard/layout');
export const saveLayout = (body: { widgets: DashboardWidget[]; spans: DashboardSpan[] }) =>
  apiRequest<DashboardLayout>('/dashboard/layout', { method: 'PUT', body });
export const resetLayout = () =>
  apiRequest<DashboardLayout>('/dashboard/layout', { method: 'DELETE' });
