import type { TeamWeek } from '@intime/contracts';
import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { attendanceKeys } from './keys';

export const getTeamWeek = (from: string, skip: number) =>
  apiRequest<TeamWeek>(`/team-week?${new URLSearchParams({ from, skip: String(skip) })}`);

export const getTeamWeekQueryOptions = (from: string) =>
  infiniteQueryOptions({
    queryKey: attendanceKeys.teamWeek(from),
    queryFn: ({ pageParam }) => getTeamWeek(from, pageParam),
    initialPageParam: 0,
    // another week keeps this one on screen until it arrives
    placeholderData: keepPreviousData,
    getNextPageParam: (last) => {
      const next = last.skip + last.items.length;
      return last.items.length > 0 && next < last.total ? next : undefined;
    },
    retry: false,
  });

/** One week of me and my team, more people at a time (docs/adr/0056-who-is-in.md). */
export const useTeamWeek = (from: string) => useInfiniteQuery(getTeamWeekQueryOptions(from));
