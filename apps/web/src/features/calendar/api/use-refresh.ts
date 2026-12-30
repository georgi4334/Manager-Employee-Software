import { useQueryClient } from '@tanstack/react-query';
import { calendarKeys } from './keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: calendarKeys.all });
}
