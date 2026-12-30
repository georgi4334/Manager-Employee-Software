import type { DashboardWidget } from '@intime/contracts';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { initials } from '@/components/ui/tiles';
import { SLOT_BG } from '@/features/dashboard/components/charts/colors';
import { type Tone, StatCard } from '@/features/dashboard/components/ui';
import { cn } from '@/utils/cn';
import { useLang } from './widget-parts';

/**
 * The figure cards on top of the dashboard (docs/adr/0045-dashboard-charts.md, "Figure cards"). Each leads with one
 * number; a small chart and its words follow, more of them as the card gets wider. Graphics are `aria-hidden`, every
 * value is also text.
 */

export function Stat({
  id,
  icon,
  tone,
  to,
  query,
  value,
  note,
  trend,
  chart,
}: {
  id: DashboardWidget;
  icon: LucideIcon;
  tone: Tone;
  to: string;
  query: { isPending: boolean; isError: boolean };
  value: ReactNode;
  note?: ReactNode;
  trend?: number[];
  chart?: ReactNode;
}) {
  const { t } = useLang();
  const ready = !query.isPending && !query.isError;
  return (
    <StatCard
      title={t(`widgets.${id}.title`)}
      icon={icon}
      tone={tone}
      to={to}
      value={query.isPending ? '…' : query.isError ? '–' : value}
      note={ready ? note : undefined}
      trend={ready ? trend : undefined}
      chart={ready ? chart : undefined}
    />
  );
}

/** Names with a swatch and a count on one wrapping line (a compact legend for small cards). */
export function InlineLegend({
  items,
}: {
  items: { key: string; label: string; value: string; slot: number }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn('inline-block size-2 shrink-0 rounded-[2px]', SLOT_BG[item.slot])}
          />
          <span>{item.label}</span>
          <span className="tabular-nums text-muted-foreground">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Initials of up to `max` people, then "+N"; the names are read from `label`. */
export function Faces({
  people,
  max,
  label,
}: {
  people: { id: string; firstName: string; lastName: string }[];
  max: number;
  label: string;
}) {
  const { t } = useLang();
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ul className="flex -space-x-1.5" aria-hidden="true">
        {shown.map((p) => (
          <li
            key={p.id}
            className="grid size-7 place-items-center rounded-full border-2 border-surface bg-accent text-[0.625rem] font-semibold text-accent-foreground"
          >
            {initials(p.firstName, p.lastName)}
          </li>
        ))}
        {more > 0 && (
          <li className="grid size-7 place-items-center rounded-full border-2 border-surface bg-secondary text-[0.625rem] font-semibold text-secondary-foreground">
            {t('widgets.stat_presence.more', { count: more })}
          </li>
        )}
      </ul>
    </div>
  );
}

export const fullName = (p: { firstName: string; lastName: string }) =>
  `${p.firstName} ${p.lastName}`;
