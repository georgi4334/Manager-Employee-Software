import type { Compensation } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { compensationKeys } from './keys';

export const getCompensation = (employeeId: string) =>
  apiRequest<Compensation>(`/employees/${employeeId}/compensation`);

export const getCompensationQueryOptions = (employeeId: string) =>
  queryOptions({
    queryKey: compensationKeys.of(employeeId),
    queryFn: () => getCompensation(employeeId),
    retry: false,
    // Pay is never kept around: read it again every time the card opens.
    gcTime: 0,
  });

export const useCompensation = (employeeId: string, enabled: boolean) =>
  useQuery({ ...getCompensationQueryOptions(employeeId), enabled });
