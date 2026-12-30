import type { MyChecklistItemList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { checklistKeys } from './keys';

export const getMyItems = () => apiRequest<MyChecklistItemList>('/checklists/my-items');

export const getMyItemsQueryOptions = () =>
  queryOptions({
    queryKey: checklistKeys.mine,
    queryFn: getMyItems,
    retry: false,
    staleTime: 60_000,
  });

export const useMyItems = (enabled = true) => useQuery({ ...getMyItemsQueryOptions(), enabled });
