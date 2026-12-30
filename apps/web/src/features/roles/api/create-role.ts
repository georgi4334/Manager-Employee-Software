import type { RoleDetail, RoleRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createRole = (body: RoleRequest) =>
  apiRequest<RoleDetail>('/roles', { method: 'POST', body });

export function useCreateRole() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: (body: RoleRequest) => createRole(body), onSuccess: refresh });
}
