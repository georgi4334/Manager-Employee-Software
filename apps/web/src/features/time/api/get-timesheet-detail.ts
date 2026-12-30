import type { TimeWeek } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { timeKeys } from './keys';

export const getTimesheetDetail = (id: string) => apiRequest<TimeWeek>(`/time/timesheets/${id}`);

export const getTimesheetDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: timeKeys.sheet(id),
    queryFn: () => getTimesheetDetail(id),
    retry: false,
  });

export const useTimesheetDetail = (id: string, enabled: boolean) =>
  useQuery({ ...getTimesheetDetailQueryOptions(id), enabled });
