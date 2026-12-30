import type { CreateCompetencyRequest, ReviewCycle } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const addCompetency = (cycleId: string, body: CreateCompetencyRequest) =>
  apiRequest<ReviewCycle>(`/reviews/cycles/${cycleId}/competencies`, { method: 'POST', body });

export function useAddCompetency(cycleId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof addCompetency>[1]) => addCompetency(cycleId, body),
    onSuccess: refresh,
  });
}
