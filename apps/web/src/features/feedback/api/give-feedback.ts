import type { CreateFeedbackRequest, FeedbackItem } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const giveFeedback = (body: CreateFeedbackRequest) =>
  apiRequest<FeedbackItem>('/feedback', { method: 'POST', body });

export function useGiveFeedback() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: giveFeedback, onSuccess: refresh });
}
