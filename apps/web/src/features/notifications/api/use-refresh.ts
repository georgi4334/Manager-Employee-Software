import { useQueryClient } from '@tanstack/react-query';
import { notificationKeys } from './keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: notificationKeys.all });
}
