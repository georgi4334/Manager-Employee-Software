import { useQueryClient } from '@tanstack/react-query';
import { requestKeys } from './keys';

/** Reads the lists again after a change, also after a refused one: somebody else was faster. */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: requestKeys.all });
}
