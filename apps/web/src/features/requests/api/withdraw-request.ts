import type { RequestItem } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const withdrawRequest = (id: string) =>
  apiRequest<RequestItem>(`/requests/${id}/withdraw`, { method: 'POST' });

export function useWithdrawRequest() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: withdrawRequest, onSettled: refresh });
}
