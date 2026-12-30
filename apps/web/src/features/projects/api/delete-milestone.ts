import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteMilestone = (projectId: string, id: string) =>
  apiRequest(`/projects/${projectId}/milestones/${id}`, { method: 'DELETE' });

export function useDeleteMilestone(projectId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => deleteMilestone(projectId, id),
    onSuccess: refresh,
  });
}
