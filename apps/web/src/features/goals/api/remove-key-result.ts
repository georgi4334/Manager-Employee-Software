import type { GoalDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const removeKeyResult = (goalId: string, id: string) =>
  apiRequest<GoalDetail>(`/goals/${goalId}/key-results/${id}`, { method: 'DELETE' });

export function useRemoveKeyResult(goalId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => removeKeyResult(goalId, id),
    onSuccess: refresh,
  });
}
