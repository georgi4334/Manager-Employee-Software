import type { CreateTimeEntryRequest, TimeEntry } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createEntry = (body: CreateTimeEntryRequest) =>
  apiRequest<TimeEntry>('/time/entries', { method: 'POST', body });

export function useCreateEntry() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createEntry, onSuccess: refresh });
}
