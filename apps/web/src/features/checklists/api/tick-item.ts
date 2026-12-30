import type { ChecklistDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const tickItem = (id: string, itemId: string, done: boolean) =>
  apiRequest<ChecklistDetail>(`/checklists/${id}/items/${itemId}/done`, {
    method: 'PUT',
    body: { done },
  });

/** Ticks an item of any checklist (the inbox and "My to-dos" tick items of several checklists). */
export function useTickItem() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      checklistId,
      itemId,
      done,
    }: {
      checklistId: string;
      itemId: string;
      done: boolean;
    }) => tickItem(checklistId, itemId, done),
    onSuccess: refresh,
  });
}
