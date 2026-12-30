import { type DashboardLayout, normalizeDashboard } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { dashboardKeys } from './keys';

/** The layout with one width per widget (an older API answers without widths: the defaults apply). */
async function fetchNormalized(): Promise<DashboardLayout> {
  const layout = await getDashboardLayout();
  return { ...layout, ...normalizeDashboard(layout.widgets, layout.spans ?? []) };
}

export const getDashboardLayout = () => apiRequest<DashboardLayout>('/dashboard/layout');

export const getDashboardLayoutQueryOptions = () =>
  queryOptions({
    queryKey: dashboardKeys.layout,
    queryFn: fetchNormalized,
    retry: false,
  });

export const useDashboardLayout = () => useQuery(getDashboardLayoutQueryOptions());
