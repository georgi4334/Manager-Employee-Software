import type { CreateTeamRequest, Team } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createTeam = (body: CreateTeamRequest) =>
  apiRequest<Team>('/org/teams', { method: 'POST', body });

export function useCreateTeam() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createTeam, onSuccess: refresh });
}
