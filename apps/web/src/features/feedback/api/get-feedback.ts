import type { FeedbackList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { feedbackKeys, type ListParams } from './keys';

export const PAGE_SIZE = 25;

export const getFeedback = ({ box, employeeId, page }: ListParams) => {
  const query = new URLSearchParams({ box, page: String(page), pageSize: String(PAGE_SIZE) });
  if (box === 'received' && employeeId) query.set('employeeId', employeeId);
  return apiRequest<FeedbackList>(`/feedback?${query}`);
};

export const getFeedbackQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: feedbackKeys.list(params),
    queryFn: () => getFeedback(params),
    // The last page stays while the next one loads, but never under another box or person.
    placeholderData: (previous, query) => {
      const last = query?.queryKey[2];
      return last?.box === params.box && last.employeeId === params.employeeId
        ? previous
        : undefined;
    },
    retry: false,
  });

export const useFeedback = (params: ListParams, enabled = true) =>
  useQuery({ ...getFeedbackQueryOptions(params), enabled });
