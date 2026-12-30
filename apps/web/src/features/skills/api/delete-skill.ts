import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteSkill = (id: string) => apiRequest(`/skills/${id}`, { method: 'DELETE' });

export function useDeleteSkill() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteSkill, onSuccess: refresh });
}
