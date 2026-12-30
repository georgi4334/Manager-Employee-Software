import { useEffect, useState } from 'react';

/**
 * The time the user last looked: when the component mounts and whenever the page comes back to the front (tab shown
 * again, window focused). No timer runs in between, so nothing is recomputed while nobody is looking.
 */
export function useViewedAt(): Date {
  const [at, setAt] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setAt(new Date());
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return at;
}
