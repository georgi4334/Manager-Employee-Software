import { useQueryClient } from '@tanstack/react-query';
import { attendanceKeys } from './keys';

/** A change moves today's status, the team view and every list, so everything under "attendance" is refreshed. */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: attendanceKeys.all });
}
