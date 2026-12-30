import type { ChecklistTemplateList } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { checklistKeys } from './keys';

export const getTemplates = () => apiRequest<ChecklistTemplateList>('/checklist-templates');

export const getTemplatesQueryOptions = () =>
  queryOptions({
    queryKey: checklistKeys.templates,
    queryFn: getTemplates,
    retry: false,
  });

export const useTemplates = (enabled = true) =>
  useQuery({ ...getTemplatesQueryOptions(), enabled });
