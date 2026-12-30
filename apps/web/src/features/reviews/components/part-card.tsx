import type { UserPen } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

/** A part (self or manager) as a card: icon, heading, its state in words, then the content. */
export function PartCard({
  icon: Icon,
  heading,
  state,
  children,
}: {
  icon: typeof UserPen;
  heading: string;
  state: { text: string; tone: 'done' | 'open' | 'muted' };
  children: ReactNode;
}) {
  return (
    <section aria-label={heading} className="space-y-4 rounded-xl glass p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
          {heading}
        </h2>
        <span
          className={cn(
            'rounded-full border px-2.5 py-0.5 text-xs font-medium',
            state.tone === 'done' && 'border-success text-success',
            state.tone === 'open' && 'border-info text-info',
            state.tone === 'muted' && 'border-border text-muted-foreground',
          )}
        >
          {state.text}
        </span>
      </div>
      {children}
    </section>
  );
}
