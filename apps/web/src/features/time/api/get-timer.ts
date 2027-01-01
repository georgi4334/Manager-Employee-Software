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
    refetchOnWindowFocus: true,
  });

/** Re-read when the page comes back to the front: the timer may have been started or stopped elsewhere. */
export const useTimer = (enabled = true) => useQuery({ ...getTimerQueryOptions(), enabled });
