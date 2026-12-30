import { useEffect, useState } from 'react';

/** The delay after typing and the shortest query that is sent. */
export const REMOTE_DELAY_MS = 250;
export const REMOTE_MIN_CHARS = 2;

/** The typed text after a short pause, or '' while it is too short to send. */
export function useDebouncedQuery(text: string): string {
  const [value, setValue] = useState('');
  useEffect(() => {
    const trimmed = text.trim();
    const timer = setTimeout(
      () => setValue(trimmed.length >= REMOTE_MIN_CHARS ? trimmed : ''),
      REMOTE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [text]);
  return value;
}
