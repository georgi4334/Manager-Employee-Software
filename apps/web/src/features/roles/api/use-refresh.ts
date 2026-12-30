import { useQueryClient } from '@tanstack/react-query';
import { roleKeys } from './keys';

/** A role change also changes what people holding it may do, and the user list shows role names. */
export function useRefresh() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: roleKeys.all }),
      client.invalidateQueries({ queryKey: ['users'] }),
    ]);
}
