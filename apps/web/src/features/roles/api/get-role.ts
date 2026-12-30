import type { RoleDetail } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { roleKeys } from './keys';

export const getRole = (id: string) => apiRequest<RoleDetail>(`/roles/${id}`);

export const getRoleQueryOptions = (id: string | undefined) =>
  queryOptions({
    queryKey: roleKeys.one(id ?? ''),
    queryFn: () => getRole(id!),
    retry: false,
  });

export const useRole = (id: string | undefined) =>
  useQuery({ ...getRoleQueryOptions(id), enabled: Boolean(id) });
