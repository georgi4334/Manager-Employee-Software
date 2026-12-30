import type { DashboardLayout, DashboardSpan, DashboardWidget } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useLayoutMutation } from './use-layout-mutation';

export const saveLayout = (body: { widgets: DashboardWidget[]; spans: DashboardSpan[] }) =>
  apiRequest<DashboardLayout>('/dashboard/layout', { method: 'PUT', body });

export const useSaveLayout = () =>
  useLayoutMutation((body: { widgets: DashboardWidget[]; spans: DashboardSpan[] }) =>
    saveLayout(body),
  );
