import type { ChecklistList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { checklistKeys, type ListParams } from './keys';

export const PAGE_SIZE = 25;

export const getChecklists = (params: ListParams) =>
  apiRequest<ChecklistList>(
    `/checklists?${new URLSearchParams({
      kind: params.kind,
      status: params.status,
      page: String(params.page),
      pageSize: String(PAGE_SIZE),
      ...(params.employeeId ? { employeeId: params.employeeId } : {}),
    })}`,
  );

export const getChecklistsQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: checklistKeys.list(params),
    queryFn: () => getChecklists(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useChecklists = (params: ListParams, enabled = true) =>
  useQuery({ ...getChecklistsQueryOptions(params), enabled });
