import type { FeedbackItem } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const reportFeedback = (id: string) =>
  apiRequest<FeedbackItem>(`/feedback/${id}/report`, { method: 'POST' });

export function useReportFeedback() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: reportFeedback, onSuccess: refresh });
}
