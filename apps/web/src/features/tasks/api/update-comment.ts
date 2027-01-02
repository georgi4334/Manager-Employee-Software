import type { CommentRequest, TaskComment } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateComment = (taskId: string, commentId: string, body: CommentRequest) =>
  apiRequest<TaskComment>(`/tasks/${taskId}/comments/${commentId}`, { method: 'PATCH', body });

export function useUpdateComment(taskId: string, commentId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: CommentRequest) => updateComment(taskId, commentId, body),
    onSuccess: refresh,
  });
}
