import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const deleteCycle = (id: string) =>
  apiRequest(`/reviews/cycles/${id}`, { method: 'DELETE' });

export function useDeleteCycle() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteCycle, onSuccess: refresh });
}
