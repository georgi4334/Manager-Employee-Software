import type { LeaveConflicts } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { leaveKeys } from '@/api/leave/keys';
import { apiRequest } from '@/lib/api-client';

export const getLeaveConflicts = (requestId: string) =>
  apiRequest<LeaveConflicts>(`/leave/requests/${requestId}/conflicts`);

export const getLeaveConflictsQueryOptions = (requestId: string) =>
  queryOptions({
    queryKey: leaveKeys.conflicts(requestId),
    queryFn: () => getLeaveConflicts(requestId),
    retry: false,
  });

/** What a request collides with (projects, milestones, tasks); fetched only when the approver asks. */
export const useLeaveConflicts = (requestId: string, enabled: boolean) =>
  useQuery({ ...getLeaveConflictsQueryOptions(requestId), enabled });
