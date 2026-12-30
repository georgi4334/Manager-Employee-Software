import { useQueryClient } from '@tanstack/react-query';
import { leaveKeys } from '@/api/leave/keys';

/** Requests change balances and pending approvals everywhere, so everything under "leave" is refreshed. */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: leaveKeys.all });
}
