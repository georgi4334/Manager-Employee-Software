import type { ClientList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { projectKeys } from '@/api/projects/keys';
import { apiRequest } from '@/lib/api-client';

export const getClients = () => apiRequest<ClientList>('/clients');

export const getClientsQueryOptions = () =>
  queryOptions({
    queryKey: projectKeys.clients,
    queryFn: getClients,
    retry: false,
  });

export const useClients = (enabled = true) => useQuery({ ...getClientsQueryOptions(), enabled });
