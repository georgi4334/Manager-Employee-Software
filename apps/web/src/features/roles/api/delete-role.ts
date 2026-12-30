import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteRole = (id: string) => apiRequest(`/roles/${id}`, { method: 'DELETE' });

export function useDeleteRole(id: string) {
  const refresh = useRefresh();
  return useMutation({ mutationFn: () => deleteRole(id), onSuccess: refresh });
}
