import type { OneOnOneStatus, OneOnOneSummary } from '@intime/contracts';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Hourglass,
  ListChecks,
  Repeat,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { DateTile } from '@/components/ui/date-tile';
import { paths } from '@/config/paths';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { endTime } from '../utils/forms';

/** Each status has its own icon and outline, as on the goal cards. */
const STATUS_PILL: Record<OneOnOneStatus, { icon: LucideIcon; className: string }> = {
  scheduled: { icon: CalendarClock, className: 'border-primary text-primary' },
  done: { icon: CheckCircle2, className: 'border-success bg-success text-success-foreground' },
  cancelled: { icon: Ban, className: 'border-border text-muted-foreground' },
};

function Detail({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

/** Who and when beside the date tile, the status, and the rest under a thin line; `title` is the link or heading. */
export function MeetingSummary({ meeting, title }: { meeting: OneOnOneSummary; title: ReactNode }) {
  const { t, i18n } = useTranslation('meetings');
  const language = i18n.resolvedLanguage ?? 'en';
  const { icon: StatusIcon, className: pill } = STATUS_PILL[meeting.status];
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <DateTile date={meeting.date} tinted={meeting.status === 'scheduled'} />
          <div className="min-w-0 space-y-1">
            {title}
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium">
              <span>{formatDay(meeting.date, language, { dateStyle: 'full' })}</span>
              <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                <Clock className="size-4 shrink-0 text-accent-foreground" aria-hidden="true" />
                {t('card.times', {
                  from: meeting.time,
                  to: endTime(meeting.time, meeting.durationMinutes),
                })}
              </span>
            </p>
          </div>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 self-start rounded-full border px-2.5 py-0.5 text-xs font-semibold',
            pill,
          )}
        >
          <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
          {t(`status.${meeting.status}`)}
        </span>
      </div>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border pt-3 text-sm">
        <Detail icon={Hourglass}>{t('card.minutes', { count: meeting.durationMinutes })}</Detail>
        {meeting.repeatWeeks && (
          <Detail icon={Repeat}>{t('repeat.every', { count: meeting.repeatWeeks })}</Detail>
        )}
        <Detail icon={UserRound}>{t(`role.${meeting.role}`)}</Detail>
        {meeting.openActionItems > 0 && (
          <Detail icon={ListChecks}>
            {t('card.openItems', { count: meeting.openActionItems })}
          </Detail>
        )}
      </p>
    </div>
  );
}

export function MeetingCard({ meeting }: { meeting: OneOnOneSummary }) {
  const { t } = useTranslation('meetings');
  const person = `${meeting.other.firstName} ${meeting.other.lastName}`;
  return (
    <li className="relative rounded-xl glass p-4 transition-transform duration-[var(--dur-fast)] ease-[var(--ease-ios)] glass-hover motion-safe:hover:-translate-y-0.5">
      <MeetingSummary
        meeting={meeting}
        title={
          <Link
            to={paths.oneOnOnes.detail.getHref(meeting.id)}
            className={cn(
              'block break-words text-base font-semibold leading-snug after:absolute after:inset-0 after:content-[""]',
              meeting.status === 'cancelled' && 'text-muted-foreground line-through',
            )}
          >
            {t('card.with', { name: person })}
          </Link>
        }
      />
    </li>
  );
}
