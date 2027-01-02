import { useSearchParams } from 'react-router';
import { paths } from '@/config/paths';

/** What the link of a card adds to the history, so that closing the task goes back instead of forward. */
export interface TaskLinkState {
  openedFromList: true;
}

/** The address of a task over the list as it is now: view, project and search stay. */
export function useTaskLink() {
  const [params] = useSearchParams();
  return (id: string) => ({
    to: paths.tasks.getHref({ ...Object.fromEntries(params), task: id }),
    state: { openedFromList: true } satisfies TaskLinkState,
  });
}
