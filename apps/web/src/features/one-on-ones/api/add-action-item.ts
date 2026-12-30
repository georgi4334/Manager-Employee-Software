import type { CreateActionItemRequest, OneOnOneDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const addActionItem = (id: string, body: CreateActionItemRequest) =>
  apiRequest<OneOnOneDetail>(`/one-on-ones/${id}/action-items`, { method: 'POST', body });

export function useAddActionItem(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof addActionItem>[1]) => addActionItem(id, body),
    onSuccess: refresh,
  });
}
