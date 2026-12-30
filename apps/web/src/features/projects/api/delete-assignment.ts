import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteAssignment = (projectId: string, id: string) =>
  apiRequest(`/projects/${projectId}/assignments/${id}`, { method: 'DELETE' });

export function useDeleteAssignment(projectId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => deleteAssignment(projectId, id),
    onSuccess: refresh,
  });
}
