import type { ReopenRequest, ReviewDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const reopen = (id: string, body: ReopenRequest) =>
  apiRequest<ReviewDetail>(`/reviews/${id}/reopen`, { method: 'POST', body });

export function useReopen(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (part: 'self' | 'manager') => reopen(id, { part }),
    onSuccess: refresh,
  });
}
