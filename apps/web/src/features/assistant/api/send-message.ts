import type { AiChatResponse } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { aiKeys } from './keys';

export const sendMessage = (message: string, conversationId: string | null) =>
  apiRequest<AiChatResponse>('/ai/chat', {
    method: 'POST',
    body: { message, ...(conversationId ? { conversationId } : {}) },
  });

export function useSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ message, conversationId }: { message: string; conversationId: string | null }) =>
      sendMessage(message, conversationId),
    onSuccess: (reply) => {
      void client.invalidateQueries({ queryKey: aiKeys.conversations });
      void client.invalidateQueries({ queryKey: aiKeys.conversation(reply.conversationId) });
    },
  });
}
