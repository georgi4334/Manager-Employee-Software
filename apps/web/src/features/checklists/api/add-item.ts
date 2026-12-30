import type { ChecklistDetail, CreateChecklistItemRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const addItem = (id: string, body: CreateChecklistItemRequest) =>
  apiRequest<ChecklistDetail>(`/checklists/${id}/items`, { method: 'POST', body });

export function useAddItem(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: CreateChecklistItemRequest) => addItem(id, body),
    onSuccess: refresh,
  });
}
