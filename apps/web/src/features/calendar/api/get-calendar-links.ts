import type { CalendarLinkList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { calendarKeys } from './keys';

export const getCalendarLinks = () => apiRequest<CalendarLinkList>('/calendar/links');

export const getCalendarLinksQueryOptions = () =>
  queryOptions({ queryKey: calendarKeys.links, queryFn: getCalendarLinks, retry: false });

/** The person's own connected calendars, and whether the company allows them. Never an address. */
export const useCalendarLinks = () => useQuery(getCalendarLinksQueryOptions());
