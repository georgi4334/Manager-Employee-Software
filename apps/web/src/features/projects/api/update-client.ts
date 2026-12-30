import type { Client, UpdateClientRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateClient = (id: string, body: UpdateClientRequest) =>
  apiRequest<Client>(`/clients/${id}`, { method: 'PATCH', body });

export function useUpdateClient(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateClient>[1]) => updateClient(id, body),
    onSuccess: refresh,
  });
}
