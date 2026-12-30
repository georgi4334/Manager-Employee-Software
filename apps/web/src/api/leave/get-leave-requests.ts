import type { LeaveRequestList } from '@intime/contracts';
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { leaveKeys, type RequestParams } from './keys';

export const ABSENCE_PAGE_SIZE = 10;

export const getLeaveRequests = (params: RequestParams) => {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.employeeId) query.set('employeeId', params.employeeId);
  if (params.status) query.set('status', params.status);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.approvable) query.set('approvable', 'true');
  if (params.absences) query.set('absences', 'true');
  return apiRequest<LeaveRequestList>(`/leave/requests?${query}`);
};

export const getLeaveRequestsQueryOptions = (params: RequestParams) =>
  queryOptions({
    queryKey: leaveKeys.requests(params),
    queryFn: () => getLeaveRequests(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useLeaveRequests = (params: RequestParams, enabled = true) =>
  useQuery({ ...getLeaveRequestsQueryOptions(params), enabled });

export const getAbsencesQueryOptions = (from: string, to: string) =>
  infiniteQueryOptions({
    queryKey: leaveKeys.absences(from, to),
    queryFn: ({ pageParam }) =>
      getLeaveRequests({ from, to, absences: true, page: pageParam, pageSize: ABSENCE_PAGE_SIZE }),
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    retry: false,
  });

/** Who is off in a period, ten requests at a time. */
export const useAbsences = (from: string, to: string, enabled: boolean) =>
  useInfiniteQuery({ ...getAbsencesQueryOptions(from, to), enabled });
