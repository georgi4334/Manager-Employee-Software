import type { DashboardLayout } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useLayoutMutation } from './use-layout-mutation';

export const resetLayout = () =>
  apiRequest<DashboardLayout>('/dashboard/layout', { method: 'DELETE' });

export const useResetLayout = () => useLayoutMutation(() => resetLayout());
