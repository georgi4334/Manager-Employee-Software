import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteRecord = (id: string) =>
  apiRequest(`/attendance/records/${id}`, { method: 'DELETE' });

export function useDeleteRecord() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteRecord, onSuccess: refresh });
}
