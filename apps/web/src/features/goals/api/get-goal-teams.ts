import type { GoalTeams } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { goalKeys } from './keys';

export const getGoalTeams = () => apiRequest<GoalTeams>('/goals/teams');

export const getGoalTeamsQueryOptions = () =>
  queryOptions({
    queryKey: goalKeys.teams,
    queryFn: getGoalTeams,
    retry: false,
  });

export const useGoalTeams = () => useQuery(getGoalTeamsQueryOptions());
