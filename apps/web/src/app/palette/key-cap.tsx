import type { ReactNode } from 'react';

/** A key cap, for the shortcut and the hints (decoration: the keys are also described to assistive tech). */
export function KeyCap({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-b-2 border-border bg-surface px-1.5 font-sans text-[0.6875rem] font-medium text-muted-foreground">
      {children}
    </kbd>
  );
}
