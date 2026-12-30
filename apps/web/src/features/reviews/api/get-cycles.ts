import type { ReviewCycleList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { reviewKeys } from './keys';

export const getCycles = () => apiRequest<ReviewCycleList>('/reviews/cycles');

export const getCyclesQueryOptions = () =>
  queryOptions({
    queryKey: reviewKeys.cycles,
    queryFn: getCycles,
    retry: false,
  });

export const useCycles = (enabled = true) => useQuery({ ...getCyclesQueryOptions(), enabled });
