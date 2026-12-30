import type { CalendarEvent, CreateEventRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createEvent = (body: CreateEventRequest) =>
  apiRequest<CalendarEvent>('/calendar/events', { method: 'POST', body });

export function useCreateEvent() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createEvent, onSuccess: refresh });
}
