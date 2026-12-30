import { useQueryClient } from '@tanstack/react-query';
import { checklistKeys } from './keys';

/** Any change can move a checklist's progress, the "my items" list and the inbox. */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: checklistKeys.all });
}
