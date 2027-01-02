import type { CalendarLink, UpdateCalendarLinkRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefreshLinks } from './use-refresh-links';

export const updateCalendarLink = (id: string, body: UpdateCalendarLinkRequest) =>
  apiRequest<CalendarLink>(`/calendar/links/${id}`, { method: 'PATCH', body });

export function useUpdateCalendarLink(id: string) {
  const refresh = useRefreshLinks();
  return useMutation({
    mutationFn: (body: UpdateCalendarLinkRequest) => updateCalendarLink(id, body),
    onSettled: refresh,
  });
}
