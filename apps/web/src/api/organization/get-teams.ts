import type { Team } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { orgKeys } from './keys';

export const getTeams = () => apiRequest<Team[]>('/org/teams');

export const getTeamsQueryOptions = () =>
  queryOptions({
    queryKey: orgKeys.teams,
    queryFn: getTeams,
    retry: false,
  });

export const useTeams = () => useQuery(getTeamsQueryOptions());
