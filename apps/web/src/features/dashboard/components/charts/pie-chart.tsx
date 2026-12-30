import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { pieArcs, ringPath } from '../../utils/chart-data';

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
