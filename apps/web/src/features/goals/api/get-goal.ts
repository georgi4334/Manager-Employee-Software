import type { GoalDetail } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { goalKeys } from './keys';

export const getGoal = (id: string) => apiRequest<GoalDetail>(`/goals/${id}`);

export const getGoalQueryOptions = (id: string) =>
  queryOptions({
    queryKey: goalKeys.detail(id),
    queryFn: () => getGoal(id),
    retry: false,
  });

export const useGoal = (id: string) => useQuery(getGoalQueryOptions(id));
