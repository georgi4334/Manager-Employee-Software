import type { SetTeamMembersRequest, Team } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const setTeamMembers = (id: string, body: SetTeamMembersRequest) =>
  apiRequest<Team>(`/org/teams/${id}/members`, { method: 'PUT', body });

export function useSetTeamMembers(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof setTeamMembers>[1]) => setTeamMembers(id, body),
    onSuccess: refresh,
  });
}
