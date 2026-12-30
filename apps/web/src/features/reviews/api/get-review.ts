import type { ReviewDetail } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { reviewKeys } from './keys';

export const getReview = (id: string) => apiRequest<ReviewDetail>(`/reviews/${id}`);

export const getReviewQueryOptions = (id: string) =>
  queryOptions({
    queryKey: reviewKeys.detail(id),
    queryFn: () => getReview(id),
    retry: false,
  });

export const useReview = (id: string) => useQuery(getReviewQueryOptions(id));
