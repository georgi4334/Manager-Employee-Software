import { cn } from '@/utils/cn';
import { percentOf } from '../../utils/chart-data';
import { SLOT_BG } from './colors';
import type { Segment } from './segment-bar';

export type MiniState = 'normal' | 'future' | 'over' | 'warning';

export interface MiniColumn {
  key: string;
  /** A short name under the column (a weekday letter, a bucket). */
  label: string;
  /** Name and value for the hover title. */
  title: string;
  value: number;
  /** Stacked parts (they add up to `value`); without them the column is one neutral fill. */
  segments?: Segment[];
  /** `future`: an empty slot, never a zero bar; `over`/`warning`: the status fill. */
  state?: MiniState;
  /** Outlined, with its label in bold. */
  today?: boolean;
  /** A figure written above the column. */
  text?: string;
  /** Weekends and other quiet columns are drawn narrower. */
  quiet?: boolean;
}

const MINI_FILL: Record<MiniState, string> = {
  normal: 'bg-chart-2',
  future: '',
  over: 'bg-danger',
  warning: 'bg-warning',
};

/**
 * Small columns for a figure card: each sits in a faint slot of full height (so a day not reached yet reads as empty,
 * not as zero), with an optional dashed reference line. Decoration only: the card writes the values.
 */
export function MiniColumns({
  columns,
  max,
  reference,
  height = 'h-12',
}: {
  columns: MiniColumn[];
  max: number;
  reference?: { value: number; label: string };
  height?: string;
}) {
  return (
    <div aria-hidden="true" className={cn('space-y-1', columns.some((c) => c.text) && 'pt-4')}>
      <div className={cn('relative flex items-end gap-1', height)}>
        {reference && reference.value <= max && (
          <div
            className="pointer-events-none absolute inset-x-0 z-[1] border-t-[1.5px] border-dashed border-muted-foreground"
            style={{ bottom: `${percentOf(reference.value, max)}%` }}
          >
            <span className="absolute -top-3.5 right-0 rounded bg-surface/80 px-0.5 text-[0.625rem] leading-3 text-muted-foreground">
              {reference.label}
            </span>
          </div>
        )}
        {columns.map((col) => {
          const state = col.state ?? 'normal';
          const shown = (col.segments ?? []).filter((s) => s.value > 0);
          const fill = state === 'future' ? 0 : percentOf(col.value, max);
          return (
            <div
              key={col.key}
              data-state={state}
              data-today={col.today || undefined}
              title={col.title}
              className={cn(
                'relative flex h-full flex-col items-center justify-end',
                col.quiet ? 'flex-[0.6]' : 'flex-1',
              )}
            >
              {col.text && (
                <span className="absolute -top-4 text-[0.625rem] tabular-nums text-muted-foreground">
                  {col.text}
                </span>
              )}
              <div
                className={cn(
                  'relative flex h-full w-full max-w-5 flex-col-reverse overflow-hidden rounded-t-[4px] bg-surface-muted',
                  state === 'future' && 'border border-dashed border-border bg-transparent',
                  col.today && 'ring-2 ring-primary ring-offset-1 ring-offset-surface',
                )}
              >
                {fill > 0 &&
                  (shown.length > 0 ? (
                    <div
                      className="motion-grow-y flex w-full flex-col-reverse gap-[2px]"
                      style={{ height: `${Math.max(fill, 4)}%` }}
                    >
                      {shown.map((s, i) => (
                        <span
                          key={s.key}
                          title={s.title}
                          className={cn(
                            'block w-full min-h-[2px]',
                            SLOT_BG[s.slot],
                            i === shown.length - 1 && 'rounded-t-[4px]',
                          )}
                          style={{ flexGrow: s.value, flexBasis: 0 }}
                        />
                      ))}
                    </div>
                  ) : (
                    <span
                      className={cn('motion-grow-y block w-full rounded-t-[4px]', MINI_FILL[state])}
                      style={{ height: `${Math.max(fill, 4)}%` }}
                    />
                  ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex gap-1">
        {columns.map((col) => (
          <span
            key={col.key}
            className={cn(
              'truncate text-center text-[0.6875rem] text-muted-foreground',
              col.quiet ? 'flex-[0.6]' : 'flex-1',
              col.today && 'font-semibold text-foreground',
            )}
          >
            {col.label}
          </span>
        ))}
      </div>
    </div>
  );
}
