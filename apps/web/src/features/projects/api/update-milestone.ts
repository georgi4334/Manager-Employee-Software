import type { Milestone, UpdateMilestoneRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateMilestone = (projectId: string, id: string, body: UpdateMilestoneRequest) =>
  apiRequest<Milestone>(`/projects/${projectId}/milestones/${id}`, { method: 'PATCH', body });

export function useUpdateMilestone(projectId: string, id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateMilestone>[2]) =>
      updateMilestone(projectId, id, body),
    onSuccess: refresh,
  });
}
