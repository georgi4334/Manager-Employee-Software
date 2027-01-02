import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteComment = (taskId: string, commentId: string) =>
  apiRequest(`/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' });

export function useDeleteComment(taskId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (commentId: string) => deleteComment(taskId, commentId),
    onSuccess: refresh,
  });
}
