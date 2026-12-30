import type { EmployeeList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { employeeKeys, type ListParams } from './keys';

export const PAGE_SIZE = 25;

export const getEmployees = ({ q, status, page }: ListParams) => {
  const query = new URLSearchParams({ status, page: String(page), pageSize: String(PAGE_SIZE) });
  if (q.trim()) query.set('q', q.trim());
  return apiRequest<EmployeeList>(`/employees?${query}`);
};

export const getEmployeesQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: employeeKeys.list(params),
    queryFn: () => getEmployees(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useEmployees = (params: ListParams) => useQuery(getEmployeesQueryOptions(params));
