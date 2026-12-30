import type { FeedbackItem } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const keepFeedback = (id: string) =>
  apiRequest<FeedbackItem>(`/feedback/${id}/keep`, { method: 'POST' });

export function useKeepFeedback() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: keepFeedback, onSuccess: refresh });
}
