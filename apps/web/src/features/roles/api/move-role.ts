import type { RoleDetail, RoleParentRequest } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { roleKeys } from './keys';

export const moveRole = (id: string, body: RoleParentRequest) =>
  apiRequest<RoleDetail>(`/roles/${id}/parent`, { method: 'PUT', body });

/** Display only (ADR 0036): moving a role changes no permission, so only the role screens refresh. */
export function useMoveRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, parentId }: { id: string; parentId: string | null }) =>
      moveRole(id, { parentId }),
    onSuccess: () => client.invalidateQueries({ queryKey: roleKeys.all }),
  });
}
