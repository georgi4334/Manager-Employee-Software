import type { ChecklistDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteItem = (id: string, itemId: string) =>
  apiRequest<ChecklistDetail>(`/checklists/${id}/items/${itemId}`, { method: 'DELETE' });

export function useDeleteItem(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (itemId: string) => deleteItem(id, itemId),
    onSuccess: refresh,
  });
}
