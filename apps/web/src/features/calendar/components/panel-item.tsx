import { useTranslation } from 'react-i18next';
import { initials } from '@/components/ui/tiles';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { KIND_EVENT } from '../utils/kinds';
import { PanelEvent } from './panel-event';
import { Bar, OpenButton, type PanelItemProps } from './panel-parts';

/** One item of the day panel, each kind in its own form. */
export function PanelItem(props: PanelItemProps) {
  const { kind } = props.item;
  return (
    <li className="group relative py-3 last:pb-0">
      {kind === 'holiday' ? (
        <HolidayRow {...props} />
      ) : kind === 'leave' ? (
        <LeaveRow {...props} />
      ) : (
        <PanelEvent {...props} />
      )}
    </li>
  );
}

/** One line: the day's name and whose it is. */
function HolidayRow(props: PanelItemProps) {
  const { item } = props;
  return (
    <div className="flex items-center gap-3">
      <Bar kind="holiday" />
      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3 py-0.5">
        <OpenButton {...props}>{item.title}</OpenButton>
        {item.who && <span className="shrink-0 text-sm">{item.who}</span>}
      </span>
    </div>
  );
}

/** A person who is away: initials, name, the type and the dates. */
function LeaveRow(props: PanelItemProps) {
  const { item } = props;
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const [first = '', ...rest] = (item.who ?? '').split(' ');
  const short = (date: string) => formatDay(date, language, { day: 'numeric', month: 'short' });
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={cn(
          'event-tint grid size-10 shrink-0 place-items-center rounded-full text-xs font-semibold',
          KIND_EVENT.leave,
        )}
      >
        {initials(first, rest.at(-1))}
      </span>
      <div className="min-w-0">
        <OpenButton {...props}>{item.who || item.title}</OpenButton>
        <p className="flex flex-wrap gap-x-3 text-sm">
          {item.who && (
            <span>
              {item.title}
              {item.pending && ` (${t('day.pending')})`}
            </span>
          )}
          {item.startDate !== item.endDate && (
            <span className="tabular-nums">
              {t('day.span', { from: short(item.startDate), to: short(item.endDate) })}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
