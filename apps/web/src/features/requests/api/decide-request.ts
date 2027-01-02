import type { DecideRequest, RequestItem } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const decideRequest = ({ id, body }: { id: string; body: DecideRequest }) =>
  apiRequest<RequestItem>(`/requests/${id}/decide`, { method: 'POST', body });

export function useDecideRequest() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: decideRequest, onSettled: refresh });
}
