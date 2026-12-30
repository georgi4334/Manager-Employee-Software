import type { Task, TaskStatus, UpdateTaskRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateTask = (id: string, body: UpdateTaskRequest) =>
  apiRequest<Task>(`/tasks/${id}`, { method: 'PATCH', body });

export function useUpdateTask(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateTask>[1]) => updateTask(id, body),
    onSuccess: refresh,
  });
}

/** A status change from the board (drag and drop); the same request as the status select. */
export function useMoveTask() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) => updateTask(id, { status }),
    onSuccess: refresh,
  });
}
