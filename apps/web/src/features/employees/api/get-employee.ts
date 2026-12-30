import type { Employee } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { employeeKeys } from '@/api/employees/keys';
import { apiRequest } from '@/lib/api-client';

export const getEmployee = (id: string) => apiRequest<Employee>(`/employees/${id}`);

export const getEmployeeQueryOptions = (id: string) =>
  queryOptions({
    queryKey: employeeKeys.detail(id),
    queryFn: () => getEmployee(id),
    retry: false,
  });

/** No id (the create form) asks for nothing; an empty id would otherwise request `/employees/`. */
export const useEmployee = (id: string) =>
  useQuery({ ...getEmployeeQueryOptions(id), enabled: id !== '' });
