import type { ManagerReviewRequest, ReviewDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const saveManager = (id: string, body: ManagerReviewRequest) =>
  apiRequest<ReviewDetail>(`/reviews/${id}/manager`, { method: 'PUT', body });

export const submitManager = (id: string) =>
  apiRequest<ReviewDetail>(`/reviews/${id}/manager/submit`, { method: 'POST' });

export function useWriteManager(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      body,
      submit,
    }: {
      body: Parameters<typeof saveManager>[1];
      submit: boolean;
    }) => {
      const saved = await saveManager(id, body);
      return submit ? submitManager(id) : saved;
    },
    onSuccess: refresh,
  });
}
