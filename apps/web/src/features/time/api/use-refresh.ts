import { useQueryClient } from '@tanstack/react-query';
import { timeKeys } from './keys';

/** Timer, entries, weeks and sheets depend on each other: refresh all of "time" after any change. */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: timeKeys.all });
}
