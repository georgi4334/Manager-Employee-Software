import type { AiConversationList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { aiKeys } from './keys';

export const getConversations = () => apiRequest<AiConversationList>('/ai/conversations');

export const getConversationsQueryOptions = () =>
  queryOptions({
    queryKey: aiKeys.conversations,
    queryFn: getConversations,
    retry: false,
  });

export const useConversations = (enabled = true) =>
  useQuery({ ...getConversationsQueryOptions(), enabled });
