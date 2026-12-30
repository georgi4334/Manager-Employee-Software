import type { LeaveSettings } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { leaveKeys } from '@/api/leave/keys';
import { apiRequest } from '@/lib/api-client';

export const getLeaveSettings = () => apiRequest<LeaveSettings>('/leave/settings');

export const getLeaveSettingsQueryOptions = () =>
  queryOptions({
    queryKey: leaveKeys.settings,
    queryFn: getLeaveSettings,
    retry: false,
  });

export const useLeaveSettings = () => useQuery(getLeaveSettingsQueryOptions());
