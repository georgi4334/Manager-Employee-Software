import type { HeatLevel } from '../../utils/chart-data';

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

export const TONE_BG: Record<Tone, string> = {
  neutral: 'bg-chart-2',
  warning: 'bg-warning',
  danger: 'bg-danger',
};
