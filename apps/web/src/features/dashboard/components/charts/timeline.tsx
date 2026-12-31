import type { CSSProperties } from 'react';
import { cn } from '@/utils/cn';
import { type DateRange, timelineSpans } from '../../utils/timeline-data';
import { SLOT_BG } from './colors';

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
