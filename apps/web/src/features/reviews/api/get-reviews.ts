import type { ReviewList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { type ListParams, reviewKeys } from './keys';

export const PAGE_SIZE = 25;

export const getReviews = ({ box, cycleId, page }: ListParams) => {
  const query = new URLSearchParams({ box, page: String(page), pageSize: String(PAGE_SIZE) });
  if (cycleId) query.set('cycleId', cycleId);
  return apiRequest<ReviewList>(`/reviews?${query}`);
};

export const getReviewsQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: reviewKeys.list(params),
    queryFn: () => getReviews(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useReviews = (params: ListParams, enabled = true) =>
  useQuery({ ...getReviewsQueryOptions(params), enabled });
