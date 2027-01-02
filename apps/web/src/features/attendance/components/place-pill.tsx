import type { TeamDayState } from '@intime/contracts';
import { CalendarOff, CircleDashed, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';
import { MODE_ICON } from './record-row';

const STYLE: Record<TeamDayState, { icon: LucideIcon; pill: string }> = {
  office: { icon: MODE_ICON.office, pill: 'border-transparent bg-accent text-accent-foreground' },
  remote: {
    icon: MODE_ICON.remote,
    pill: 'border-transparent bg-secondary text-secondary-foreground',
  },
  field: { icon: MODE_ICON.field, pill: 'border-border bg-surface text-foreground' },
  away: { icon: CalendarOff, pill: 'border-transparent text-muted-foreground' },
  unset: { icon: CircleDashed, pill: 'border-dashed border-border text-muted-foreground' },
};

/** Where somebody is on one day, in words: a place, away (never why) or not set. */
export function PlacePill({
  state,
  half = false,
  iconClass,
}: {
  state: TeamDayState;
  half?: boolean;
  iconClass?: string;
}) {
  const { t } = useTranslation('attendance');
  const { icon: Icon, pill } = STYLE[state];
  return (
    <span className="inline-flex flex-col items-center gap-0.5">
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold',
          pill,
        )}
      >
        <Icon className={cn('size-3.5 shrink-0', iconClass)} aria-hidden="true" />
        {t(`week.state.${state}`)}
      </span>
      {half && <span className="text-xs text-muted-foreground">{t('week.half')}</span>}
    </span>
  );
}
