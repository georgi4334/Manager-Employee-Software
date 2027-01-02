import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefreshLinks } from './use-refresh-links';

export const deleteCalendarLink = (id: string) =>
  apiRequest<void>(`/calendar/links/${id}`, { method: 'DELETE' });

export function useDeleteCalendarLink(id: string) {
  const refresh = useRefreshLinks();
  return useMutation({ mutationFn: () => deleteCalendarLink(id), onSettled: refresh });
}
