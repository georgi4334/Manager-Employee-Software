import { cn } from '@/utils/cn';
import { percentOf } from '../../utils/chart-data';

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
