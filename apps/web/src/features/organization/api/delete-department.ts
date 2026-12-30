import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteDepartment = (id: string) =>
  apiRequest(`/org/departments/${id}`, { method: 'DELETE' });

export function useDeleteDepartment(id: string) {
  const refresh = useRefresh();
  return useMutation({ mutationFn: () => deleteDepartment(id), onSuccess: refresh });
}
