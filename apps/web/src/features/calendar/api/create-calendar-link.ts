import type { CalendarLinkCreated, CreateCalendarLinkRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefreshLinks } from './use-refresh-links';

export const createCalendarLink = (body: CreateCalendarLinkRequest) =>
  apiRequest<CalendarLinkCreated>('/calendar/links', { method: 'POST', body });

export function useCreateCalendarLink() {
  const refresh = useRefreshLinks();
  return useMutation({
    mutationFn: createCalendarLink,
    onSettled: refresh,
    // The answer holds the address: it goes with the dialog and is not kept like other answers.
    gcTime: 0,
  });
}
