import type { FindTimeRequest, FindTimeResponse } from '@intime/contracts';
import { queryOptions, useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const findTime = (body: FindTimeRequest) =>
  apiRequest<FindTimeResponse>('/calendar/find-time', { method: 'POST', body });

/** Searched when asked for, with a button. */
export const useFindTime = () => useMutation({ mutationFn: findTime });

/** Searched as soon as what to look for is known. Never kept: a free time may be taken a moment later. */
export const getFreeTimesQueryOptions = (body: FindTimeRequest | null) =>
  queryOptions({
    queryKey: ['free-times', body] as const,
    queryFn: () => findTime(body!),
    enabled: body !== null,
    gcTime: 0,
    retry: false,
  });

export const useFreeTimes = (body: FindTimeRequest | null) =>
  useQuery(getFreeTimesQueryOptions(body));
