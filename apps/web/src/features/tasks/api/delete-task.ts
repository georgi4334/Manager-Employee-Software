import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteTask = (id: string) => apiRequest(`/tasks/${id}`, { method: 'DELETE' });

export function useDeleteTask() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteTask, onSuccess: refresh });
}
