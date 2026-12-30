import type { Client, CreateClientRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createClient = (body: CreateClientRequest) =>
  apiRequest<Client>('/clients', { method: 'POST', body });

export function useCreateClient() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createClient, onSuccess: refresh });
}
