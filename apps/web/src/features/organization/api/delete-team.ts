import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteTeam = (id: string) => apiRequest(`/org/teams/${id}`, { method: 'DELETE' });

export function useDeleteTeam(id: string) {
  const refresh = useRefresh();
  return useMutation({ mutationFn: () => deleteTeam(id), onSuccess: refresh });
}
