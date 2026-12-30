import type { ChecklistDetail, StartChecklistRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const startChecklist = (body: StartChecklistRequest) =>
  apiRequest<ChecklistDetail>('/checklists', { method: 'POST', body });

export function useStartChecklist() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: StartChecklistRequest) => startChecklist(body),
    onSuccess: refresh,
  });
}
