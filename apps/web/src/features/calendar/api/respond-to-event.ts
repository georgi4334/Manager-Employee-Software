import type { AttendeeResponse, CalendarEvent } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const respondToEvent = (id: string, response: Exclude<AttendeeResponse, 'needs_action'>) =>
  apiRequest<CalendarEvent>(`/calendar/events/${id}/response`, {
    method: 'PUT',
    body: { response },
  });

export function useRespond(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (response: Exclude<AttendeeResponse, 'needs_action'>) =>
      respondToEvent(id, response),
    onSuccess: refresh,
  });
}
