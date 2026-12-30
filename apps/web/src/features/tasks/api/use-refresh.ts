import { useQueryClient } from '@tanstack/react-query';
import { taskKeys } from '@/api/tasks/keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: taskKeys.all });
}
