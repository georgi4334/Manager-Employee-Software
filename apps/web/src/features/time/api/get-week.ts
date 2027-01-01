import type { TimeWeek } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { timeKeys } from './keys';

export const getWeek = (weekStart: string) =>
  apiRequest<TimeWeek>(`/time/week?${new URLSearchParams({ weekStart })}`);

export const getWeekQueryOptions = (weekStart: string) =>
  queryOptions({
    queryKey: timeKeys.week(weekStart),
    queryFn: () => getWeek(weekStart),
    retry: false,
  });

export const useWeek = (weekStart: string, enabled = true) =>
  useQuery({ ...getWeekQueryOptions(weekStart), enabled });
