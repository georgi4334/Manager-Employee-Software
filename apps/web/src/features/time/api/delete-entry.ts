import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteEntry = (id: string) => apiRequest(`/time/entries/${id}`, { method: 'DELETE' });

export function useDeleteEntry() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteEntry, onSuccess: refresh });
}
