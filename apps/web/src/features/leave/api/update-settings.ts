import type { LeaveSettings, UpdateLeaveSettingsRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateSettings = (body: UpdateLeaveSettingsRequest) =>
  apiRequest<LeaveSettings>('/leave/settings', { method: 'PUT', body });

export function useUpdateSettings() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: updateSettings, onSuccess: refresh });
}
