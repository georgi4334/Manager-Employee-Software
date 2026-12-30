import type { CreateProjectRequest, ProjectDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createProject = (body: CreateProjectRequest) =>
  apiRequest<ProjectDetail>('/projects', { method: 'POST', body });

export function useCreateProject() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createProject, onSuccess: refresh });
}
