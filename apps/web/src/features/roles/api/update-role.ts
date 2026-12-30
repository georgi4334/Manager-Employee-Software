import type { RoleDetail, RoleRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateRole = (id: string, body: RoleRequest) =>
  apiRequest<RoleDetail>(`/roles/${id}`, { method: 'PUT', body });

export function useUpdateRole(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: RoleRequest) => updateRole(id, body),
    onSuccess: refresh,
  });
}
