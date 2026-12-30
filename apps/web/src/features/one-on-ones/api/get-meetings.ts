import type { OneOnOneList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { type ListParams, meetingKeys } from './keys';

export const PAGE_SIZE = 25;

export const getMeetings = ({ status, page }: ListParams) =>
  apiRequest<OneOnOneList>(
    `/one-on-ones?${new URLSearchParams({ status, page: String(page), pageSize: String(PAGE_SIZE) })}`,
  );

export const getMeetingsQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: meetingKeys.list(params),
    queryFn: () => getMeetings(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useMeetings = (params: ListParams) => useQuery(getMeetingsQueryOptions(params));
