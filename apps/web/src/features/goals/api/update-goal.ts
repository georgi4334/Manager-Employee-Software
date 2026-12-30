import type { GoalDetail, UpdateGoalRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateGoal = (id: string, body: UpdateGoalRequest) =>
  apiRequest<GoalDetail>(`/goals/${id}`, { method: 'PATCH', body });

export function useUpdateGoal(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateGoal>[1]) => updateGoal(id, body),
    onSuccess: refresh,
  });
}
