import { useQueryClient } from '@tanstack/react-query';
import { skillKeys } from './keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: skillKeys.all });
}
