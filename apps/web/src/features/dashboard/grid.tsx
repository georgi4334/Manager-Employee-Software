import type { DashboardSpan } from '@intime/contracts';
import { createContext, useContext } from 'react';
import { useMediaQuery } from '@/shared/lib/use-media-query';

/**
 * The dashboard grid (docs/adr/0044-dashboard-grid.md): 1 column on phones, 2 from `sm`, 3 from `lg`, 4 (quarters)
 * from `xl`.
 */
export const GRID_CLASS = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export type GridColumns = 1 | 2 | 3 | 4;

/** How wide a widget is drawn; on narrower screens a span takes at most every column there is. */
export const SPAN_CLASS: Record<DashboardSpan, string> = {
  1: '',
  2: 'sm:col-span-2',
  3: 'sm:col-span-2 lg:col-span-3',
  4: 'sm:col-span-2 lg:col-span-3 xl:col-span-4',
};

/** The number of columns the grid has on this screen (Tailwind's `sm`, `lg` and `xl`). */
export function useGridColumns(): GridColumns {
  const sm = useMediaQuery('(min-width: 40rem)');
  const lg = useMediaQuery('(min-width: 64rem)');
  const xl = useMediaQuery('(min-width: 80rem)');
  return xl ? 4 : lg ? 3 : sm ? 2 : 1;
}

/** The width a widget is drawn at on this screen, in columns. */
export function renderedSpan(span: DashboardSpan, columns: GridColumns): DashboardSpan {
  return Math.min(span, columns) as DashboardSpan;
}

const WidgetSpanContext = createContext<DashboardSpan>(1);

export const WidgetSpanProvider = WidgetSpanContext.Provider;

/**
 * How many columns the widget around this component takes as rendered (1 on phones, at most 2 on tablets, 3 on `lg`), so a widget
 * can show more when it has more room.
 */
export function useWidgetSpan(): DashboardSpan {
  return useContext(WidgetSpanContext);
}
