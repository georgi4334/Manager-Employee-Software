import type { Assignment, UpdateAssignmentRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateAssignment = (projectId: string, id: string, body: UpdateAssignmentRequest) =>
  apiRequest<Assignment>(`/projects/${projectId}/assignments/${id}`, { method: 'PATCH', body });

export function useUpdateAssignment(projectId: string, id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateAssignment>[2]) =>
      updateAssignment(projectId, id, body),
    onSuccess: refresh,
  });
}
