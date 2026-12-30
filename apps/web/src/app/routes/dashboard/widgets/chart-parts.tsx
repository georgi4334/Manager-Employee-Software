import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type LegendItem, Legend } from '@/features/dashboard/components/charts/legend';
import { type PieSlice, PieChart } from '@/features/dashboard/components/charts/pie-chart';
import { type Segment, SegmentBar } from '@/features/dashboard/components/charts/segment-bar';
import { Muted } from '@/features/dashboard/components/ui';
import { shares } from '@/features/dashboard/utils/chart-data';
import { useLang } from './widget-parts';

/*
 * Chart widgets (docs/adr/0045-dashboard-charts.md). Every one has three views by width (useWidgetSpan): a quarter shows
 * the figure and the smallest mark, a half the chart, three quarters and full the chart with every value and more data.
 */

export const wide = (span: number) => span >= 3;

/** "Last 12 weeks" under a chart title, so the period is never a guess. */
export function Period({ children }: { children: ReactNode }) {
  return <p className="-mt-2 mb-3 text-xs text-muted-foreground">{children}</p>;
}

/** The one number a compact view leads with, and what it means. */
export function Figure({ value, note }: { value: ReactNode; note?: ReactNode }) {
  return (
    <div className="mb-3">
      <p className="text-2xl font-semibold">{value}</p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

export function Withheld() {
  const { t } = useTranslation('analytics');
  return <Muted>{t('suppressed')}</Muted>;
}

/** Segments plus their legend for one whole: values and shares in text, the bar is decoration. */
export function Split({
  parts,
  valueText,
  size,
  columns = 1,
}: {
  parts: { key: string; label: string; value: number; slot: number }[];
  valueText: (value: number) => string;
  size: 'thin' | 'tall';
  columns?: 1 | 2 | 3;
}) {
  const { t } = useLang();
  const percents = shares(parts.map((p) => p.value));
  const segments: Segment[] = parts.map((p, i) => ({
    key: p.key,
    value: p.value,
    slot: p.slot,
    title: t('partTitle', { label: p.label, value: valueText(p.value), percent: percents[i] }),
  }));
  const legend: LegendItem[] = parts.map((p, i) => ({
    key: p.key,
    label: p.label,
    value: t('partValue', { value: valueText(p.value), percent: percents[i] }),
    slot: p.slot,
  }));
  return (
    <div className="space-y-3">
      <SegmentBar segments={segments} size={size} />
      <Legend items={legend} columns={columns} />
    </div>
  );
}

/** One whole of at most three parts as a pie beside (or above) its legend; ADR 0045 allows nothing larger. */
export function PieSplit({
  parts,
  valueText,
  stacked,
  center,
}: {
  parts: { key: string; label: string; value: number; slot: number }[];
  valueText: (value: number) => string;
  stacked: boolean;
  /** The whole, written in the donut's hole. */
  center?: ReactNode;
}) {
  const { t } = useLang();
  const percents = shares(parts.map((p) => p.value));
  const slices: PieSlice[] = parts.map((p, i) => ({
    key: p.key,
    value: p.value,
    slot: p.slot,
    title: t('partTitle', { label: p.label, value: valueText(p.value), percent: percents[i] }),
  }));
  const legend: LegendItem[] = parts.map((p, i) => ({
    key: p.key,
    label: p.label,
    value: t('partValue', { value: valueText(p.value), percent: percents[i] }),
    slot: p.slot,
  }));
  return (
    <div className={stacked ? 'space-y-3' : 'flex items-center gap-5'}>
      <PieChart slices={slices} hole={0.62} className={stacked ? 'mx-auto w-32' : 'w-40'}>
        {center}
      </PieChart>
      <div className="min-w-0 flex-1">
        <Legend items={legend} />
      </div>
    </div>
  );
}
