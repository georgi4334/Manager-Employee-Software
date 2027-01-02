import type { RequestKindList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { requestKeys } from './keys';

export const getRequestKinds = () => apiRequest<RequestKindList>('/requests/kinds');

export const getRequestKindsQueryOptions = () =>
  queryOptions({ queryKey: requestKeys.kinds, queryFn: getRequestKinds, retry: false });

export const useRequestKinds = () => useQuery(getRequestKindsQueryOptions());
