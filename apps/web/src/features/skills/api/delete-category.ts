import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteCategory = (id: string) =>
  apiRequest(`/skills/categories/${id}`, { method: 'DELETE' });

export function useDeleteCategory() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteCategory, onSuccess: refresh });
}
