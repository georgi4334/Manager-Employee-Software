import type { Assignment, CreateAssignmentRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createAssignment = (projectId: string, body: CreateAssignmentRequest) =>
  apiRequest<Assignment>(`/projects/${projectId}/assignments`, { method: 'POST', body });

export function useCreateAssignment(projectId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof createAssignment>[1]) => createAssignment(projectId, body),
    onSuccess: refresh,
  });
}
