import type { RetentionOverview } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { retentionKeys } from './keys';

export const getRetention = () => apiRequest<RetentionOverview>('/privacy/retention');

export const getRetentionQueryOptions = () =>
  queryOptions({
    queryKey: retentionKeys.overview,
    queryFn: getRetention,
    retry: false,
  });

export const useRetention = () => useQuery(getRetentionQueryOptions());
