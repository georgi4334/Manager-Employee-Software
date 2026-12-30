import { useQueryClient } from '@tanstack/react-query';
import { projectKeys } from '@/api/projects/keys';

/** Staffing, milestones and clients change lists, details and health everywhere: refresh all of "projects". */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: projectKeys.all });
}
