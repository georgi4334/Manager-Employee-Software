import type { OneOnOneDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const removeActionItem = (id: string, itemId: string) =>
  apiRequest<OneOnOneDetail>(`/one-on-ones/${id}/action-items/${itemId}`, { method: 'DELETE' });

export function useRemoveActionItem(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (itemId: string) => removeActionItem(id, itemId),
    onSuccess: refresh,
  });
}
