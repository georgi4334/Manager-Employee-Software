import { useQueryClient } from '@tanstack/react-query';
import { feedbackKeys } from './keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: feedbackKeys.all });
}
