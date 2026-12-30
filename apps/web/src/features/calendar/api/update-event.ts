import type { CalendarEvent, SeriesScopeQuery, UpdateEventRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { scopeQuery } from './scope-query';
import { useRefresh } from './use-refresh';

export const updateEvent = (id: string, body: UpdateEventRequest, scope?: SeriesScopeQuery) =>
  apiRequest<CalendarEvent>(`/calendar/events/${id}${scopeQuery(scope)}`, {
    method: 'PATCH',
    body,
  });

export function useUpdateEvent(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      body,
      scope,
    }: {
      body: Parameters<typeof updateEvent>[1];
      scope?: SeriesScopeQuery;
    }) => updateEvent(id, body, scope),
    onSuccess: refresh,
  });
}
