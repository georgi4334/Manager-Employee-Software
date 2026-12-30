import type { CreateReviewCycleRequest, ReviewCycle } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createCycle = (body: CreateReviewCycleRequest) =>
  apiRequest<ReviewCycle>('/reviews/cycles', { method: 'POST', body });

export function useCreateCycle() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createCycle, onSuccess: refresh });
}
