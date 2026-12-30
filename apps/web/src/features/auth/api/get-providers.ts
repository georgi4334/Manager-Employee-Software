import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { authKeys } from '@/lib/auth';

export const getProviders = () => apiRequest<{ google: boolean }>('/auth/providers');

export const getProvidersQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.providers,
    queryFn: getProviders,
    staleTime: 5 * 60_000,
    retry: false,
  });

export const useProviders = () => useQuery(getProvidersQueryOptions());
