import type { RequestKind, UpdateRequestKind } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateRequestKind = ({ id, body }: { id: string; body: UpdateRequestKind }) =>
  apiRequest<RequestKind>(`/requests/kinds/${id}`, { method: 'PUT', body });

export function useUpdateRequestKind() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: updateRequestKind, onSuccess: refresh });
}
