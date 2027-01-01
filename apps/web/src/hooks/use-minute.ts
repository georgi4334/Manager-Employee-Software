import { useEffect, useState } from 'react';
import { useViewedAt } from './use-viewed-at';

const MINUTE = 60_000;

/**
 * The time for a figure that counts up from `since`: it moves on with every full minute since then, while the page is
 * in front, and at once when the page comes back to the front. So the same figure in two places never differs. Without
 * `since` nothing runs.
 */
export function useMinute(since: string | undefined): Date {
  const viewedAt = useViewedAt();
  const [at, setAt] = useState(viewedAt);
  useEffect(() => {
    if (!since) return;
    const start = Date.parse(since);
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(
        () => {
          if (document.visibilityState === 'visible') setAt(new Date());
          wait();
        },
        MINUTE - ((Date.now() - start) % MINUTE),
      );
    };
    wait();
    return () => clearTimeout(timer);
  }, [since]);
  return at > viewedAt ? at : viewedAt;
}
