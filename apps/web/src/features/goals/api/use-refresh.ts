import { useQueryClient } from '@tanstack/react-query';
import { goalKeys } from './keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: goalKeys.all });
}
