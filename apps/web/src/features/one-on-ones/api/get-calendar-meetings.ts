import type { OneOnOneCalendar } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { meetingKeys } from './keys';

export const getCalendarMeetings = (from: string, to: string) =>
  apiRequest<OneOnOneCalendar>(`/one-on-ones/calendar?${new URLSearchParams({ from, to })}`);

export const getCalendarMeetingsQueryOptions = (from: string, to: string) =>
  queryOptions({
    queryKey: meetingKeys.calendar(from, to),
    queryFn: () => getCalendarMeetings(from, to),
    select: (data) => data.items,
    placeholderData: keepPreviousData,
    retry: false,
  });

/** Your 1:1s between two days: who, when and how often, never what about. */
export const useCalendarMeetings = (from: string, to: string, enabled: boolean) =>
  useQuery({ ...getCalendarMeetingsQueryOptions(from, to), enabled });
