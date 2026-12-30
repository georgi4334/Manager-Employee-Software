import type { TimeEntry, UpdateTimeEntryRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateEntry = (id: string, body: UpdateTimeEntryRequest) =>
  apiRequest<TimeEntry>(`/time/entries/${id}`, { method: 'PATCH', body });

export function useUpdateEntry(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateEntry>[1]) => updateEntry(id, body),
    onSuccess: refresh,
  });
}
