import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const markAllNotificationsRead = () =>
  apiRequest<{ updated: number }>('/notifications/read-all', { method: 'POST' });

export function useMarkAllRead() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });
}
