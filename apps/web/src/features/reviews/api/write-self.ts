import type { ReviewDetail, SelfReviewRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const saveSelf = (id: string, body: SelfReviewRequest) =>
  apiRequest<ReviewDetail>(`/reviews/${id}/self`, { method: 'PUT', body });

export const submitSelf = (id: string) =>
  apiRequest<ReviewDetail>(`/reviews/${id}/self/submit`, { method: 'POST' });

export function useWriteSelf(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      body,
      submit,
    }: {
      body: Parameters<typeof saveSelf>[1];
      submit: boolean;
    }) => {
      const saved = await saveSelf(id, body);
      return submit ? submitSelf(id) : saved;
    },
    onSuccess: refresh,
  });
}
