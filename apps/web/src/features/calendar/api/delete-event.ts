import type { SeriesScopeQuery } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { scopeQuery } from './scope-query';
import { useRefresh } from './use-refresh';

export const deleteEvent = (id: string, scope?: SeriesScopeQuery) =>
  apiRequest(`/calendar/events/${id}${scopeQuery(scope)}`, { method: 'DELETE' });

export function useDeleteEvent() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, scope }: { id: string; scope?: SeriesScopeQuery }) => deleteEvent(id, scope),
    onSuccess: refresh,
  });
}
