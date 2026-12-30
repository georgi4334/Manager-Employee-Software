import type { ReviewCycle, UpdateReviewCycleRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateCycle = (id: string, body: UpdateReviewCycleRequest) =>
  apiRequest<ReviewCycle>(`/reviews/cycles/${id}`, { method: 'PATCH', body });

export function useUpdateCycle(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateCycle>[1]) => updateCycle(id, body),
    onSuccess: refresh,
  });
}
