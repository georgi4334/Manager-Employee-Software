import { useQueryClient } from '@tanstack/react-query';
import { attendanceKeys } from './keys';

/** Reads the weeks again after a change; a changed usual week is in all of them. */
export function useRefreshTeamWeek() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: attendanceKeys.teamWeeks });
}
