import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const removeFeedback = (id: string) => apiRequest(`/feedback/${id}`, { method: 'DELETE' });

export function useRemoveFeedback() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: removeFeedback, onSuccess: refresh });
}
