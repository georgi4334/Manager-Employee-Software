import type { Presence } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { attendanceKeys } from './keys';

export const getPresence = () => apiRequest<Presence>('/attendance/today');

export const getPresenceQueryOptions = () =>
  queryOptions({
    queryKey: attendanceKeys.presence,
    queryFn: getPresence,
    retry: false,
  });

export const usePresence = (enabled = true) => useQuery({ ...getPresenceQueryOptions(), enabled });
