import type { OneOnOneDetail, UpdateActionItemRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateActionItem = (id: string, itemId: string, body: UpdateActionItemRequest) =>
  apiRequest<OneOnOneDetail>(`/one-on-ones/${id}/action-items/${itemId}`, {
    method: 'PATCH',
    body,
  });

export function useUpdateActionItem(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      itemId,
      body,
    }: {
      itemId: string;
      body: Parameters<typeof updateActionItem>[2];
    }) => updateActionItem(id, itemId, body),
    onSuccess: refresh,
  });
}
