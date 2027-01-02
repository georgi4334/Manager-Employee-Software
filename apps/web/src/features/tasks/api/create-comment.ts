import type { CommentRequest, TaskComment } from '@intime/contracts';
import { useIsMutating, useMutation } from '@tanstack/react-query';
import { taskKeys } from '@/api/tasks/keys';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createComment = (taskId: string, body: CommentRequest) =>
  apiRequest<TaskComment>(`/tasks/${taskId}/comments`, { method: 'POST', body });

/** `onSent` is also called when the task was closed meanwhile; a callback of `mutate` would not be. */
export function useCreateComment(taskId: string, onSent: () => void) {
  const refresh = useRefresh();
  return useMutation({
    mutationKey: taskKeys.comment(taskId),
    mutationFn: (body: CommentRequest) => createComment(taskId, body),
    onSuccess: () => {
      onSent();
      return refresh();
    },
  });
}

/** A comment on this task is on its way, perhaps from before the task was closed and opened again. */
export const useSendingComment = (taskId: string) =>
  useIsMutating({ mutationKey: taskKeys.comment(taskId) }) > 0;
