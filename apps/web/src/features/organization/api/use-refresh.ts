import { useQueryClient } from '@tanstack/react-query';
import { orgKeys } from '@/api/organization/keys';

/** Structure changes also change what employee records show (department, manager, teams). */
export function useRefresh() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: orgKeys.all }),
      client.invalidateQueries({ queryKey: ['employees'] }),
    ]);
}
