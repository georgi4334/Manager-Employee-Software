import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteGoal = (id: string) => apiRequest(`/goals/${id}`, { method: 'DELETE' });

export function useDeleteGoal() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteGoal, onSuccess: refresh });
}
