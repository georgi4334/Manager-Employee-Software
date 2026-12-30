import type { Employee } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { employeeKeys } from './keys';

export const getOwnEmployee = () => apiRequest<Employee>('/employees/me');

export const getOwnEmployeeQueryOptions = () =>
  queryOptions({
    queryKey: employeeKeys.me,
    queryFn: getOwnEmployee,
    retry: false,
  });

export const useOwnEmployee = () => useQuery(getOwnEmployeeQueryOptions());
