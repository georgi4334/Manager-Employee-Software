import type { GoalCheckInRequest, GoalDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const checkInGoal = (goalId: string, body: GoalCheckInRequest) =>
  apiRequest<GoalDetail>(`/goals/${goalId}/updates`, { method: 'POST', body });

export function useCheckIn(goalId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof checkInGoal>[1]) => checkInGoal(goalId, body),
    onSuccess: refresh,
  });
}
