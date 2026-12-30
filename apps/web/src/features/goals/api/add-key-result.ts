import type { CreateKeyResultRequest, GoalDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const addKeyResult = (goalId: string, body: CreateKeyResultRequest) =>
  apiRequest<GoalDetail>(`/goals/${goalId}/key-results`, { method: 'POST', body });

export function useAddKeyResult(goalId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof addKeyResult>[1]) => addKeyResult(goalId, body),
    onSuccess: refresh,
  });
}
