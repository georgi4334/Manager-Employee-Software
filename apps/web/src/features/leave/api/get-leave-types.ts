import type { LeaveType } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { leaveKeys } from '@/api/leave/keys';
import { apiRequest } from '@/lib/api-client';

export const getLeaveTypes = () => apiRequest<LeaveType[]>('/leave/types');

export const getLeaveTypesQueryOptions = () =>
  queryOptions({
    queryKey: leaveKeys.types,
    queryFn: getLeaveTypes,
    retry: false,
  });

export const useLeaveTypes = () => useQuery(getLeaveTypesQueryOptions());
