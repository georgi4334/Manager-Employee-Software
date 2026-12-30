import type { CalendarEventList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { calendarKeys } from './keys';

export const getEvents = (from: string, to: string) =>
  apiRequest<CalendarEventList>(`/calendar/events?${new URLSearchParams({ from, to })}`);

export const getEventsQueryOptions = (from: string, to: string) =>
  queryOptions({
    queryKey: calendarKeys.events(from, to),
    queryFn: () => getEvents(from, to),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useEvents = (from: string, to: string) => useQuery(getEventsQueryOptions(from, to));
