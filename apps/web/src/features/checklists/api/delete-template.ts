import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteTemplate = (id: string) =>
  apiRequest(`/checklist-templates/${id}`, { method: 'DELETE' });

export function useDeleteTemplate() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: (id: string) => deleteTemplate(id), onSuccess: refresh });
}
