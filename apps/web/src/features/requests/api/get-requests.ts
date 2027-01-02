import type { RequestList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { requestKeys, type ListParams } from './keys';

export const PAGE_SIZE = 25;

export const getRequests = ({ box, page }: ListParams) =>
  apiRequest<RequestList>(`/requests?box=${box}&page=${page}&pageSize=${PAGE_SIZE}`);

export const getRequestsQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: requestKeys.list(params),
    queryFn: () => getRequests(params),
    // The last page stays while the next one loads, but never under the other list.
    placeholderData: (previous, query) =>
      query?.queryKey[2].box === params.box ? previous : undefined,
    retry: false,
  });

export const useRequests = (params: ListParams, enabled = true) =>
  useQuery({ ...getRequestsQueryOptions(params), enabled });
