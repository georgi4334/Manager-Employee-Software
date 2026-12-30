import type { RoleListItem } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { roleKeys } from './keys';

export const getRoles = () => apiRequest<RoleListItem[]>('/roles');

export const getRolesQueryOptions = () =>
  queryOptions({
    queryKey: roleKeys.list,
    queryFn: getRoles,
    retry: false,
  });

export const useRoles = () => useQuery(getRolesQueryOptions());
