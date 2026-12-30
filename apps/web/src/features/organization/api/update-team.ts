import type { Team, UpdateTeamRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateTeam = (id: string, body: UpdateTeamRequest) =>
  apiRequest<Team>(`/org/teams/${id}`, { method: 'PATCH', body });

export function useUpdateTeam(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateTeam>[1]) => updateTeam(id, body),
    onSuccess: refresh,
  });
}
