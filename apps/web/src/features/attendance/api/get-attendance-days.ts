import type { AttendanceDayPage } from '@intime/contracts';
import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { attendanceKeys, type DayParams } from './keys';

export const getAttendanceDays = (params: DayParams, skip: number) => {
  const query = new URLSearchParams({
    from: params.from,
    to: params.to,
    sort: params.sort,
    skip: String(skip),
    take: String(params.take),
  });
  if (params.employeeId) query.set('employeeId', params.employeeId);
  return apiRequest<AttendanceDayPage>(`/attendance/days?${query}`);
};

export const getAttendanceDaysQueryOptions = (params: DayParams) =>
  infiniteQueryOptions({
    queryKey: attendanceKeys.days(params),
    queryFn: ({ pageParam }) => getAttendanceDays(params, pageParam),
    initialPageParam: 0,
    // a new sort or period keeps the current days on screen until the new first page arrives
    placeholderData: keepPreviousData,
    getNextPageParam: (last) => {
      const next = last.skip + last.items.length;
      return last.items.length > 0 && next < last.total ? next : undefined;
    },
    retry: false,
  });

/** Days of a period, `take` at a time: the next page starts where the loaded days end. */
export const useAttendanceDays = (params: DayParams, enabled = true) =>
  useInfiniteQuery({ ...getAttendanceDaysQueryOptions(params), enabled });
