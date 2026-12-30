import { cn } from '@/utils/cn';
import { percentOf } from '../../utils/chart-data';
import { SLOT_BG } from './colors';
import type { Segment } from './segment-bar';

export interface Column {
  key: string;
  label: string;
  /** The column's total as text, written above it. */
  text: string;
  segments: Segment[];
}

/**
 * Stacked columns from one baseline (at most 24px wide, 4px rounded top) with an optional dashed reference line that
 * carries its name and number.
 */
export function StackedColumns({
  columns,
  max,
  target,
  height = 'h-40',
}: {
  columns: Column[];
  max: number;
  target?: { value: number; label: string };
  height?: string;
}) {
  return (
    <div className="space-y-1">
      <div aria-hidden="true" className={cn('relative flex items-end gap-2', height)}>
        {target && target.value <= max && (
          <div
            className="pointer-events-none absolute inset-x-0 z-[1] border-t-[1.5px] border-dashed border-muted-foreground"
            style={{ bottom: `${percentOf(target.value, max)}%` }}
          >
            <span className="absolute -top-4 right-0 rounded bg-surface/80 px-1 text-[0.6875rem] leading-4 text-muted-foreground">
              {target.label}
            </span>
          </div>
        )}
        {columns.map((col) => {
          const total = col.segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
          const shown = col.segments.filter((s) => s.value > 0);
          return (
            <div
              key={col.key}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            >
              <span className="text-[0.6875rem] tabular-nums text-muted-foreground">
                {col.text}
              </span>
              <div
                className="motion-grow-y flex w-full max-w-6 flex-col-reverse gap-[2px]"
                style={{ height: `${Math.max(percentOf(total, max), total > 0 ? 3 : 0)}%` }}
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
            </div>
          );
        })}
      </div>
      <div aria-hidden="true" className="flex gap-2 border-t border-border pt-1">
        {columns.map((col) => (
          <span key={col.key} className="flex-1 truncate text-center text-xs font-medium">
            {col.label}
          </span>
        ))}
      </div>
    </div>
  );
}
