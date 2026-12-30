import type { GoalDetail, UpdateKeyResultRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateKeyResult = (goalId: string, id: string, body: UpdateKeyResultRequest) =>
  apiRequest<GoalDetail>(`/goals/${goalId}/key-results/${id}`, { method: 'PATCH', body });

export function useUpdateKeyResult(goalId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof updateKeyResult>[2] }) =>
      updateKeyResult(goalId, id, body),
    onSuccess: refresh,
  });
}
