import type { TimerResponse } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { timeKeys } from './keys';

export const getTimer = () => apiRequest<TimerResponse>('/time/timer');

export const getTimerQueryOptions = () =>
  queryOptions({
    queryKey: timeKeys.timer,
    queryFn: getTimer,
    retry: false,
  });

export const useTimer = (enabled = true) => useQuery({ ...getTimerQueryOptions(), enabled });
