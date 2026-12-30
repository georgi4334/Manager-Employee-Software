import type { ReactNode } from 'react';
import { CountUp } from '@/components/ui/count-up';
import { cn } from '@/utils/cn';
import { percentOf } from '../../utils/chart-data';
import { type Tone, TONE_BG } from './colors';

export interface HBar {
  key: string;
  label: ReactNode;
  value: number;
  /** The one number at the bar's tip. */
  text: string;
  tone?: Tone;
  /** A second, quieter line under the name (e.g. a status word). */
  note?: ReactNode;
}

/**
 * Magnitude per name: a name, a bar (from the left baseline, 4px rounded end) and its value at the tip, one per row.
 * The rows are a real list, so the names and values are read without the graphic.
 */
export function HBars({
  items,
  max,
  target,
}: {
  items: HBar[];
  max: number;
  /** A shared reference (e.g. 100 % of a budget) drawn as a dashed tick on every row. */
  target?: number;
}) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.key} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium">{item.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              <CountUp value={item.text} />
            </span>
          </div>
          {item.note && <p className="text-xs text-muted-foreground">{item.note}</p>}
          <div aria-hidden="true" className="relative h-2.5 rounded-r-[4px] bg-surface-muted">
            <span
              title={`${typeof item.label === 'string' ? item.label : ''} ${item.text}`.trim()}
              className={cn(
                'motion-grow-x block h-full rounded-r-[4px]',
                TONE_BG[item.tone ?? 'neutral'],
              )}
              style={{ width: `${Math.max(percentOf(item.value, max), item.value > 0 ? 2 : 0)}%` }}
            />
            {target !== undefined && target <= max && (
              <span
                className="absolute -inset-y-1 w-0 border-l-[1.5px] border-dashed border-muted-foreground"
                style={{ left: `${percentOf(target, max)}%` }}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
