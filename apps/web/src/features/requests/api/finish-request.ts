import type { RequestItem } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const finishRequest = (id: string) =>
  apiRequest<RequestItem>(`/requests/${id}/done`, { method: 'POST' });

export function useFinishRequest() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: finishRequest, onSettled: refresh });
}
