import type { ChecklistDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const cancelChecklist = (id: string) =>
  apiRequest<ChecklistDetail>(`/checklists/${id}/cancel`, { method: 'POST' });

export function useCancelChecklist(id: string) {
  const refresh = useRefresh();
  return useMutation({ mutationFn: () => cancelChecklist(id), onSuccess: refresh });
}
