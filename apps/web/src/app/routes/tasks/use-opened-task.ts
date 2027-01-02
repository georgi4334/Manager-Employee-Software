import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import type { TaskLinkState } from '@/features/tasks/hooks/use-task-link';

/** The task in the address (`?task=…`, docs/adr/0053-comments-on-tasks.md) and the way back to the list. */
export function useOpenedTask() {
  const [params, setParams] = useSearchParams();
  const { state, hash, key } = useLocation();
  const navigate = useNavigate();
  const id = params.get('task');
  // Going back takes a moment, and a second click meanwhile must not leave the page.
  const leaving = useRef(false);
  useEffect(() => {
    leaving.current = false;
  }, [id]);

  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    if ((state as Partial<TaskLinkState> | null)?.openedFromList) return void navigate(-1);
    const next = new URLSearchParams(params);
    next.delete('task');
    setParams(next, { replace: true });
  };
  // The key tells one opening from the next: another notification about the same task is a new one.
  return { id, toNewest: hash === '#comments' ? key : null, close };
}
