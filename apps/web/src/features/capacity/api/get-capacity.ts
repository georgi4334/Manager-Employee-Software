import type { Capacity } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { capacityKeys, type CapacityParams } from './keys';

export const PAGE_SIZE = 25;

export const getCapacity = (p: CapacityParams) => {
  const query = new URLSearchParams({
    from: p.from,
    to: p.to,
    page: String(p.page),
    pageSize: String(PAGE_SIZE),
  });
  if (p.projectId) query.set('projectId', p.projectId);
  if (p.q.trim()) query.set('q', p.q.trim());
  return apiRequest<Capacity>(`/capacity?${query}`);
};

export const getCapacityQueryOptions = (params: CapacityParams) =>
  queryOptions({
    queryKey: capacityKeys.list(params),
    queryFn: () => getCapacity(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useCapacity = (params: CapacityParams) => useQuery(getCapacityQueryOptions(params));
