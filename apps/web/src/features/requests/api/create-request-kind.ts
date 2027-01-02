import type { CreateRequestKind, RequestKind } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createRequestKind = (body: CreateRequestKind) =>
  apiRequest<RequestKind>('/requests/kinds', { method: 'POST', body });

export function useCreateRequestKind() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createRequestKind, onSuccess: refresh });
}
