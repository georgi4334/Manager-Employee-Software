import { useEffect, useRef } from 'react';

/**
 * Calls `onLoad` when the returned element (put it after the last item) comes near the screen, so a long list loads
 * its next page while the user scrolls. Without `IntersectionObserver` nothing happens: keep a visible "Load more"
 * button next to it, which keyboard and screen reader users need anyway.
 */
export function useLoadMore<T extends Element>(onLoad: () => void, enabled: boolean) {
  const ref = useRef<T>(null);
  const latest = useRef(onLoad);
  useEffect(() => {
    latest.current = onLoad;
  });
  useEffect(() => {
    const node = ref.current;
    if (!enabled || !node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) latest.current();
      },
      { rootMargin: '0px 0px 320px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled]);
  return ref;
}
