import type { OneOnOneDetail } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { meetingKeys } from './keys';

export const getMeeting = (id: string) => apiRequest<OneOnOneDetail>(`/one-on-ones/${id}`);

export const getMeetingQueryOptions = (id: string) =>
  queryOptions({
    queryKey: meetingKeys.detail(id),
    queryFn: () => getMeeting(id),
    retry: false,
  });

export const useMeeting = (id: string) => useQuery(getMeetingQueryOptions(id));
