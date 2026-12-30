import type { Analytics } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { analyticsKeys } from './keys';

export const getAnalytics = (from: string, to: string) =>
  apiRequest<Analytics>(`/analytics?${new URLSearchParams({ from, to })}`);

export const getAnalyticsQueryOptions = (from: string, to: string) =>
  queryOptions({
    queryKey: analyticsKeys.overview(from, to),
    queryFn: () => getAnalytics(from, to),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useAnalytics = (from: string, to: string) =>
  useQuery(getAnalyticsQueryOptions(from, to));
