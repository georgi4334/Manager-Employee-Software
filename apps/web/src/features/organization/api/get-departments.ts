import type { Department } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { orgKeys } from '@/api/organization/keys';
import { apiRequest } from '@/lib/api-client';

export const getDepartments = () => apiRequest<Department[]>('/org/departments');

export const getDepartmentsQueryOptions = () =>
  queryOptions({
    queryKey: orgKeys.departments,
    queryFn: getDepartments,
    retry: false,
  });

export const useDepartments = () => useQuery(getDepartmentsQueryOptions());
