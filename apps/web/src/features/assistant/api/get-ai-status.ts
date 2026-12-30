import type { AiStatus } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { aiKeys } from './keys';

export const getAiStatus = () => apiRequest<AiStatus>('/ai/status');

export const getAiStatusQueryOptions = () =>
  queryOptions({
    queryKey: aiKeys.status,
    queryFn: getAiStatus,
    retry: false,
  });

export const useAiStatus = () => useQuery(getAiStatusQueryOptions());
