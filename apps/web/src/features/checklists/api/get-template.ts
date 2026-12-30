import type { ChecklistTemplate } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { checklistKeys } from './keys';

export const getTemplate = (id: string) =>
  apiRequest<ChecklistTemplate>(`/checklist-templates/${id}`);

export const getTemplateQueryOptions = (id: string) =>
  queryOptions({
    queryKey: checklistKeys.template(id),
    queryFn: () => getTemplate(id),
    retry: false,
  });

export const useTemplate = (id: string, enabled = true) =>
  useQuery({ ...getTemplateQueryOptions(id), enabled: enabled && id !== '' });
