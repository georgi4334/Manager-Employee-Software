import type { ProjectDetail, UpdateProjectRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateProject = (id: string, body: UpdateProjectRequest) =>
  apiRequest<ProjectDetail>(`/projects/${id}`, { method: 'PATCH', body });

export function useUpdateProject(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateProject>[1]) => updateProject(id, body),
    onSuccess: refresh,
  });
}
