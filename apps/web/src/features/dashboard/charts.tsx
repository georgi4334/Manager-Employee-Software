import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { CountUp } from '@/shared/ui/count-up';
import {
  percentOf,
  pieArcs,
  ringPath,
  timelineSpans,
  type DateRange,
  type HeatLevel,
} from './chart-data';

/**
 * Chart pieces for the dashboard (docs/adr/0045-dashboard-charts.md). Every graphic is `aria-hidden`: the values are
 * written as text by the caller (legend, tip values, lists). Hover shows a mark's name and value (`title`).
 */

/** Fills per categorical slot (static class names so Tailwind keeps them). */
export const SLOT_BG: Record<number, string> = {
  1: 'bg-chart-1',
  2: 'bg-chart-2',
  3: 'bg-chart-3',
  4: 'bg-chart-4',
  5: 'bg-chart-5',
  6: 'bg-chart-6',
  7: 'bg-chart-7',
  8: 'bg-chart-8',
};

export const HEAT_BG: Record<HeatLevel, string> = {
  off: 'bg-surface-muted',
  leave:
    'bg-surface-muted bg-[repeating-linear-gradient(135deg,transparent_0_3px,var(--border)_3px_5px)]',
  free: 'bg-chart-seq-1',
  busy: 'bg-chart-seq-2',
  full: 'bg-chart-seq-3',
  over: 'bg-danger',
};

export type Tone = 'neutral' | 'warning' | 'danger';
const TONE_BG: Record<Tone, string> = {
  neutral: 'bg-chart-2',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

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

export interface Segment {
  key: string;
  value: number;
  slot: number;
  /** Name and value for the hover title. */
  title: string;
}

/**
 * One whole split into parts (`thin`: 8px beside its figures; `tall`: 28px standing alone). Parts at zero draw nothing;
 * touching parts are separated by a 2px gap. Pair it with a `Legend`.
 */
export function SegmentBar({
  segments,
  size = 'thin',
}: {
  segments: Segment[];
  size?: 'thin' | 'tall';
}) {
  const shown = segments.filter((s) => s.value > 0);
  const total = shown.reduce((sum, s) => sum + s.value, 0);
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex w-full gap-[2px]',
        size === 'thin' ? 'h-2 overflow-hidden rounded-full' : 'h-7',
        total === 0 && 'rounded-full bg-surface-muted',
      )}
    >
      {shown.map((s) => (
        <span
          key={s.key}
          title={s.title}
          className={cn(
            'motion-grow-x block h-full min-w-[3px]',
            SLOT_BG[s.slot],
            size === 'tall' && 'rounded-[4px]',
          )}
          style={{ flexGrow: s.value, flexBasis: 0 }}
        />
      ))}
    </div>
  );
}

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

export interface TrendPoint {
  key: string;
  label: string;
  value: number;
  title: string;
}

/**
 * Change over time: a 2px line over a 10% wash, an 8px end dot with a surface ring, the average as a dashed reference
 * line with its name and number, and the first and last labels under it.
 */
export function TrendLine({
  points,
  max,
  average,
  endText,
  height = 'h-28',
}: {
  points: TrendPoint[];
  max: number;
  average?: { value: number; label: string };
  endText?: string;
  height?: string;
}) {
  if (points.length === 0) return null;
  const x = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100);
  const y = (v: number) => 100 - percentOf(v, max);
  const line = points.map((p, i) => `${x(i).toFixed(2)},${y(p.value).toFixed(2)}`);
  const last = points[points.length - 1]!;
  return (
    <div aria-hidden="true" className="space-y-1">
      <div className={cn('relative text-chart-2', height)}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
        >
          <line
            x1="0"
            x2="100"
            y1="100"
            y2="100"
            stroke="var(--border)"
            vectorEffect="non-scaling-stroke"
          />
          <path d={`M0,100 L${line.join(' L')} L100,100 Z`} fill="currentColor" opacity="0.1" />
          <polyline
            points={line.join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {average && (
            <line
              x1="0"
              x2="100"
              y1={y(average.value)}
              y2={y(average.value)}
              stroke="var(--muted-foreground)"
              strokeWidth="1.5"
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {points.map((p, i) => (
            <rect
              key={p.key}
              x={Math.max(0, x(i) - 50 / Math.max(points.length - 1, 1))}
              width={100 / Math.max(points.length - 1, 1)}
              y="0"
              height="100"
              fill="transparent"
            >
              <title>{p.title}</title>
            </rect>
          ))}
        </svg>
        <span
          className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-2 ring-2 ring-surface"
          style={{ left: `${x(points.length - 1)}%`, top: `${y(last.value)}%` }}
        />
        {average && (
          <span
            className="absolute left-0 -translate-y-full rounded bg-surface/80 px-1 text-[0.6875rem] leading-4 text-muted-foreground"
            style={{ top: `${y(average.value)}%` }}
          >
            {average.label}
          </span>
        )}
        {endText && (
          <span
            className="absolute right-0 -translate-y-[130%] text-xs font-semibold tabular-nums text-foreground"
            style={{ top: `${y(last.value)}%` }}
          >
            {endText}
          </span>
        )}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{points[0]!.label}</span>
        {points.length > 1 && <span>{last.label}</span>}
      </div>
    </div>
  );
}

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

export interface HeatRow {
  key: string;
  label: string;
  cells: { key: string; level: HeatLevel; title: string }[];
}

/** People × days on a one-hue ramp; over-booked uses the reserved danger colour. Values are listed by the caller. */
export function Heatmap({
  rows,
  columns,
}: {
  rows: HeatRow[];
  columns: { key: string; label: string }[];
}) {
  const grid: CSSProperties = {
    gridTemplateColumns: `minmax(0, 7rem) repeat(${columns.length}, minmax(0, 1fr))`,
  };
  return (
    <div aria-hidden="true" className="grid items-center gap-[2px] text-xs" style={grid}>
      <span />
      {columns.map((c) => (
        <span key={c.key} className="truncate pb-1 text-center text-muted-foreground">
          {c.label}
        </span>
      ))}
      {rows.map((row) => (
        <HeatRowCells key={row.key} row={row} />
      ))}
    </div>
  );
}

function HeatRowCells({ row }: { row: HeatRow }) {
  return (
    <>
      <span className="truncate pr-2 font-medium">{row.label}</span>
      {row.cells.map((cell) => (
        <span
          key={cell.key}
          title={cell.title}
          className={cn('h-6 rounded-[4px]', HEAT_BG[cell.level])}
        />
      ))}
    </>
  );
}

export interface TimelineLane {
  key: string;
  label: string;
  ranges: (DateRange & { key: string; title: string; slot: number })[];
}

/** Date ranges per lane over a row of days, with a Today marker on the first day when it is today. */
export function Timeline({
  days,
  dayLabels,
  lanes,
  todayLabel,
}: {
  days: string[];
  dayLabels: string[];
  lanes: TimelineLane[];
  todayLabel: string;
}) {
  const grid: CSSProperties = {
    gridTemplateColumns: `minmax(0, 7rem) repeat(${days.length}, minmax(0, 1fr))`,
  };
  return (
    <div
      aria-hidden="true"
      className="relative grid items-center gap-x-[2px] gap-y-1.5 text-xs"
      style={grid}
    >
      <span className="text-muted-foreground">{todayLabel}</span>
      {dayLabels.map((label, i) => (
        <span
          key={days[i]}
          className={cn(
            'truncate text-center text-muted-foreground',
            i === 0 && 'font-semibold text-foreground',
          )}
        >
          {label}
        </span>
      ))}
      {lanes.map((lane, row) => (
        <TimelineRow key={lane.key} lane={lane} days={days} row={row + 2} />
      ))}
    </div>
  );
}

function TimelineRow({ lane, days, row }: { lane: TimelineLane; days: string[]; row: number }) {
  // Each range is placed on its own, so its name and colour never get paired with another range's span.
  const placed = lane.ranges.flatMap((range) => {
    const span = timelineSpans([range], days)[0];
    return span ? [{ range, span }] : [];
  });
  return (
    <>
      <span className="truncate pr-2 font-medium" style={{ gridRow: row, gridColumn: 1 }}>
        {lane.label}
      </span>
      {placed.map(({ range, span }) => (
        <span
          key={range.key}
          title={range.title}
          className={cn(
            'motion-grow-x h-4 rounded-[4px]',
            SLOT_BG[range.slot],
            span.clippedStart && 'rounded-l-none',
            span.clippedEnd && 'rounded-r-none',
          )}
          style={{ gridRow: row, gridColumn: `${span.start + 2} / ${span.end + 3}` }}
        />
      ))}
    </>
  );
}

/** A screen-reader-only list of every value a chart shows (the "table view" of a figure). */
export function ChartValues({ label, items }: { label: string; items: string[] }) {
  return (
    <ul aria-label={label} className="sr-only">
      {items.map((text, i) => (
        <li key={i}>{text}</li>
      ))}
    </ul>
  );
}

export interface PieSlice {
  key: string;
  value: number;
  slot: number;
  title: string;
}

/**
 * One whole of at most three parts (ADR 0045), clockwise from 12 o'clock in the given order. Slices are parted by a
 * 2px line in the card's colour; the values live in the legend beside it. With a `hole` it is a donut, and
 * `children` sit in its centre (the total, as text).
 */
export function PieChart({
  slices,
  hole = 0,
  className,
  children,
}: {
  slices: PieSlice[];
  hole?: number;
  className?: string;
  children?: ReactNode;
}) {
  const arcs = pieArcs(
    slices.map((s) => s.value),
    hole,
  );
  return (
    <div className={cn('relative aspect-square shrink-0', className)}>
      <svg aria-hidden="true" viewBox="-2 -2 104 104" className="size-full">
        {arcs.length === 0 ? (
          <path d={ringPath(hole)} fill="var(--surface-muted)" fillRule="evenodd" />
        ) : (
          arcs.map((arc) => {
            const slice = slices[arc.index]!;
            return (
              <path
                key={slice.key}
                d={arc.path}
                fill={`var(--chart-${slice.slot})`}
                fillRule="evenodd"
                stroke="var(--glass-solid)"
                strokeWidth={2}
                strokeLinejoin="round"
              >
                <title>{slice.title}</title>
              </path>
            );
          })
        )}
      </svg>
      {children && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          {children}
        </div>
      )}
    </div>
  );
}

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
