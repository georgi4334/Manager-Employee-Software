import type { AiConversation } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { aiKeys } from './keys';

export const getConversation = (id: string) =>
  apiRequest<AiConversation>(`/ai/conversations/${id}`);

export const getConversationQueryOptions = (id: string | null) =>
  queryOptions({
    queryKey: aiKeys.conversation(id ?? ''),
    queryFn: () => getConversation(id ?? ''),
    retry: false,
  });

export const useConversation = (id: string | null) =>
  useQuery({ ...getConversationQueryOptions(id), enabled: id !== null });
