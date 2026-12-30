import type { Compare } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { timeKeys } from './keys';

export const getCompare = (weekStart: string, employeeId?: string) => {
  const query = new URLSearchParams({ weekStart });
  if (employeeId) query.set('employeeId', employeeId);
  return apiRequest<Compare>(`/time/compare?${query}`);
};

export const getCompareQueryOptions = (weekStart: string, employeeId: string | undefined) =>
  queryOptions({
    queryKey: timeKeys.compare(weekStart, employeeId ?? 'me'),
    queryFn: () => getCompare(weekStart, employeeId),
    retry: false,
  });

/** Presence next to logged time for a week: informational, fetched only when it is shown. */
export const useCompare = (weekStart: string, employeeId: string | undefined, enabled: boolean) =>
  useQuery({ ...getCompareQueryOptions(weekStart, employeeId), enabled });
