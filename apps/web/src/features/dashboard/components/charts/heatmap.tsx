import type { CSSProperties } from 'react';
import { cn } from '@/utils/cn';
import type { HeatLevel } from '../../utils/chart-data';
import { HEAT_BG } from './colors';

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
