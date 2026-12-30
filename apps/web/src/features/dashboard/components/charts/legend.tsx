import type { ReactNode } from 'react';
import { CountUp } from '@/components/ui/count-up';
import { cn } from '@/utils/cn';
import { SLOT_BG } from './colors';

function Swatch({ slot, className }: { slot: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-2.5 shrink-0 rounded-[3px]', SLOT_BG[slot], className)}
    />
  );
}

export interface LegendItem {
  key: string;
  label: ReactNode;
  /** The figure beside the name (a count, hours, a share); text tokens only. */
  value?: ReactNode;
  slot: number;
}

/** Names with their swatch and value; the dependable identity channel for two or more series. */
export function Legend({ items, columns = 1 }: { items: LegendItem[]; columns?: 1 | 2 | 3 }) {
  return (
    <ul
      className={cn(
        'grid gap-x-4 gap-y-1.5 text-sm',
        columns === 2 && 'grid-cols-2',
        columns === 3 && 'grid-cols-3',
      )}
    >
      {items.map((item) => (
        <li key={item.key} className="flex min-w-0 items-center gap-2">
          <Swatch slot={item.slot} />
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.value !== undefined && (
            <span className="shrink-0 tabular-nums text-muted-foreground">
              <CountUp value={item.value} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
