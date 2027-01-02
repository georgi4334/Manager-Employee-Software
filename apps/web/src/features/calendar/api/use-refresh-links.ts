import { useQueryClient } from '@tanstack/react-query';
import { calendarKeys } from './keys';

/** Also after a refusal: then the list on the screen is not the list of the server. */
export function useRefreshLinks() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: calendarKeys.links });
}
