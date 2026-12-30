import type { ReviewCycle } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const moveCycle = (id: string, step: 'open' | 'calibrate' | 'close') =>
  apiRequest<ReviewCycle>(`/reviews/cycles/${id}/${step}`, { method: 'POST' });

export function useMoveCycle(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (step: Parameters<typeof moveCycle>[1]) => moveCycle(id, step),
    onSuccess: refresh,
  });
}
