import type { CreateGoalRequest, GoalDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createGoal = (body: CreateGoalRequest) =>
  apiRequest<GoalDetail>('/goals', { method: 'POST', body });

export function useCreateGoal() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createGoal, onSuccess: refresh });
}
