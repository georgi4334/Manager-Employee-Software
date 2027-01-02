import type { RequestOptionList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { requestKeys } from './keys';

export const getRequestOptions = () => apiRequest<RequestOptionList>('/requests/options');

export const getRequestOptionsQueryOptions = () =>
  queryOptions({ queryKey: requestKeys.options, queryFn: getRequestOptions, retry: false });

/** What the person can ask for, and who would take care of it. */
export const useRequestOptions = () => useQuery(getRequestOptionsQueryOptions());
