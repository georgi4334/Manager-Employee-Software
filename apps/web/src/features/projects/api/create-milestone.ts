import type { CreateMilestoneRequest, Milestone } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createMilestone = (projectId: string, body: CreateMilestoneRequest) =>
  apiRequest<Milestone>(`/projects/${projectId}/milestones`, { method: 'POST', body });

export function useCreateMilestone(projectId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof createMilestone>[1]) => createMilestone(projectId, body),
    onSuccess: refresh,
  });
}
