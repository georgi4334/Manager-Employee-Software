import type { PresencePage, PresenceSort } from '@intime/contracts';
import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { attendanceKeys } from './keys';

export const getPresencePage = (sort: PresenceSort, take: number, skip: number) =>
  apiRequest<PresencePage>(
    `/attendance/today/people?${new URLSearchParams({ sort, skip: String(skip), take: String(take) })}`,
  );

export const getPresencePageQueryOptions = (sort: PresenceSort, take: number) =>
  infiniteQueryOptions({
    queryKey: attendanceKeys.presencePage(sort, take),
    queryFn: ({ pageParam }) => getPresencePage(sort, take, pageParam),
    initialPageParam: 0,
    placeholderData: keepPreviousData,
    getNextPageParam: (last) => {
      const next = last.skip + last.items.length;
      return last.items.length > 0 && next < last.total ? next : undefined;
    },
    retry: false,
  });

/** Who is in today, `take` cards at a time, sorted on the server; the next page starts where the loaded cards end. */
export const usePresencePage = (sort: PresenceSort, take: number) =>
  useInfiniteQuery(getPresencePageQueryOptions(sort, take));
