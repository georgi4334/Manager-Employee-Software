import type { CommentRequest, TaskComment } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createComment = (taskId: string, body: CommentRequest) =>
  apiRequest<TaskComment>(`/tasks/${taskId}/comments`, { method: 'POST', body });

export function useCreateComment(taskId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: CommentRequest) => createComment(taskId, body),
    onSuccess: refresh,
  });
}
