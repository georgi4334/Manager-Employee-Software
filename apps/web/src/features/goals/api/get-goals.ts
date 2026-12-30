import type { GoalList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { goalKeys, type ListParams } from './keys';

export const PAGE_SIZE = 25;

export const getGoals = (params: ListParams) => {
  const query = new URLSearchParams({
    scope: params.scope,
    status: params.status,
    page: String(params.page),
    pageSize: String(params.pageSize ?? PAGE_SIZE),
  });
  if (params.q.trim()) query.set('q', params.q.trim());
  return apiRequest<GoalList>(`/goals?${query}`);
};

export const getGoalsQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: goalKeys.list(params),
    queryFn: () => getGoals(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useGoals = (params: ListParams, enabled = true) =>
  useQuery({ ...getGoalsQueryOptions(params), enabled });
