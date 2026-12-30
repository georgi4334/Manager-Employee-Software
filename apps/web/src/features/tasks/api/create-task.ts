import type { CreateTaskRequest, Task } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createTask = (projectId: string, body: CreateTaskRequest) =>
  apiRequest<Task>(`/projects/${projectId}/tasks`, { method: 'POST', body });

export function useCreateTask() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      projectId,
      body,
    }: {
      projectId: string;
      body: Parameters<typeof createTask>[1];
    }) => createTask(projectId, body),
    onSuccess: refresh,
  });
}
