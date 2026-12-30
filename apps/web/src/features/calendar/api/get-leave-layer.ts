import type { LeaveRequest } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { getLeaveRequests } from '@/api/leave/get-leave-requests';
import { leaveKeys } from '@/api/leave/keys';

const LEAVE_PAGE_SIZE = 100;
const LEAVE_MAX_PAGES = 5;

/** Approved and pending leave in the period for the people the caller may see (the server masks and scopes it). */
export async function getLeaveLayer(from: string, to: string): Promise<LeaveRequest[]> {
  const all: LeaveRequest[] = [];
  for (let page = 1; page <= LEAVE_MAX_PAGES; page++) {
    const result = await getLeaveRequests({ from, to, page, pageSize: LEAVE_PAGE_SIZE });
    all.push(...result.items);
    if (all.length >= result.total) break;
  }
  return all.filter((r) => r.status === 'approved' || r.status === 'pending');
}

export const getLeaveLayerQueryOptions = (from: string, to: string) =>
  queryOptions({
    // Under "leave", so every leave change refreshes it.
    queryKey: [...leaveKeys.all, 'calendar', from, to] as const,
    queryFn: () => getLeaveLayer(from, to),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useLeaveLayer = (from: string, to: string, enabled: boolean) =>
  useQuery({ ...getLeaveLayerQueryOptions(from, to), enabled });
