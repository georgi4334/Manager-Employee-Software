import { useEffect, useState } from 'react';

const REST_MS = 600;

/**
 * For two buttons that take each other's place (check in and check out, start and stop): they stay off while the
 * change is sent and a moment longer, so that a double tap does not undo with its second half what the first one did.
 */
export function useTapGuard(sending: boolean): boolean {
  const [previous, setPrevious] = useState(sending);
  const [resting, setResting] = useState(false);
  // Decided while rendering, so the next button is never on for a frame in between.
  if (sending !== previous) {
    setPrevious(sending);
    setResting(!sending);
  }
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setResting(false), REST_MS);
    return () => clearTimeout(timer);
  }, [resting]);
  return sending || resting;
}
