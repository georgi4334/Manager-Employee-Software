import { useQueryClient } from '@tanstack/react-query';
import { reviewKeys } from './keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: reviewKeys.all });
}
