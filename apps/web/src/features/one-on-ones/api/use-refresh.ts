import { useQueryClient } from '@tanstack/react-query';
import { meetingKeys } from './keys';

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: meetingKeys.all });
}
