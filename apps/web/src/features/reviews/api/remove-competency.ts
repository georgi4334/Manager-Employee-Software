import type { ReviewCycle } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const removeCompetency = (cycleId: string, id: string) =>
  apiRequest<ReviewCycle>(`/reviews/cycles/${cycleId}/competencies/${id}`, { method: 'DELETE' });

export function useRemoveCompetency(cycleId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => removeCompetency(cycleId, id),
    onSuccess: refresh,
  });
}
