import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { aiKeys } from './keys';

export const deleteConversation = (id: string) =>
  apiRequest(`/ai/conversations/${id}`, { method: 'DELETE' });

export function useDeleteConversation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteConversation,
    onSuccess: () => client.invalidateQueries({ queryKey: aiKeys.conversations }),
  });
}
