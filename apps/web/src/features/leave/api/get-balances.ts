import type { LeaveBalances } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { leaveKeys } from '@/api/leave/keys';
import { apiRequest } from '@/lib/api-client';

export const getBalances = (employeeId: string | undefined, year: number) => {
  const query = new URLSearchParams({ year: String(year) });
  if (employeeId) query.set('employeeId', employeeId);
  return apiRequest<LeaveBalances>(`/leave/balances?${query}`);
};

export const getBalancesQueryOptions = (employeeId: string | undefined, year: number) =>
  queryOptions({
    queryKey: leaveKeys.balances(employeeId, year),
    queryFn: () => getBalances(employeeId, year),
    retry: false,
  });

export const useBalances = (employeeId: string | undefined, year: number, enabled = true) =>
  useQuery({ ...getBalancesQueryOptions(employeeId, year), enabled });
