import type { ChecklistDetail, UpdateChecklistItemRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateItem = (id: string, itemId: string, body: UpdateChecklistItemRequest) =>
  apiRequest<ChecklistDetail>(`/checklists/${id}/items/${itemId}`, { method: 'PATCH', body });

export function useUpdateItem(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ itemId, body }: { itemId: string; body: UpdateChecklistItemRequest }) =>
      updateItem(id, itemId, body),
    onSuccess: refresh,
  });
}
