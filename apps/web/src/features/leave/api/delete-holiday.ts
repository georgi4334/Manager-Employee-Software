import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteHoliday = (id: string) =>
  apiRequest(`/leave/holidays/${id}`, { method: 'DELETE' });

export function useDeleteHoliday() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteHoliday, onSuccess: refresh });
}
