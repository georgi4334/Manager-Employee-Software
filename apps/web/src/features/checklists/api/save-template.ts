import type { ChecklistTemplate, TemplateRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createTemplate = (body: TemplateRequest) =>
  apiRequest<ChecklistTemplate>('/checklist-templates', { method: 'POST', body });

export const updateTemplate = (id: string, body: TemplateRequest) =>
  apiRequest<ChecklistTemplate>(`/checklist-templates/${id}`, { method: 'PUT', body });

export function useSaveTemplate(id: string | null) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: TemplateRequest) => (id ? updateTemplate(id, body) : createTemplate(body)),
    onSuccess: refresh,
  });
}
