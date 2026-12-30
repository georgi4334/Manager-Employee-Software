import type { ChecklistDetail } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { checklistKeys } from './keys';

export const getChecklist = (id: string) => apiRequest<ChecklistDetail>(`/checklists/${id}`);

export const getChecklistQueryOptions = (id: string) =>
  queryOptions({
    queryKey: checklistKeys.detail(id),
    queryFn: () => getChecklist(id),
    retry: false,
  });

export const useChecklist = (id: string) => useQuery(getChecklistQueryOptions(id));
