import { useEffect, useState } from 'react';
import { useViewedAt } from './use-viewed-at';

const MINUTE = 60_000;

/**
 * The time for a figure that counts up from `since`: it moves on with every full minute since then, while the page is
 * in front, and at once when the page comes back to the front or another `since` arrives. So the same figure in two
 * places never differs. Without `since` nothing runs.
 */
export function useMinute(since: string | undefined): Date {
  const viewedAt = useViewedAt();
  const [at, setAt] = useState(viewedAt);
  useEffect(() => {
    if (!since) return;
    const start = Date.parse(since);
    const tick = () => {
      if (document.visibilityState === 'visible') setAt(new Date());
      timer = setTimeout(tick, MINUTE - ((Date.now() - start) % MINUTE));
    };
    // the first one at once: the record may have started before this page heard of it
    let timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [since]);
  return at > viewedAt ? at : viewedAt;
}
