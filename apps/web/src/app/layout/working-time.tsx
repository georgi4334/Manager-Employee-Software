import { formatDuration } from '@intime/contracts';
import type { UseQueryResult } from '@tanstack/react-query';
import { Clock, Timer } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAttendanceStatus } from '@/features/attendance/api/get-attendance-status';
import { QuickClock } from '@/features/attendance/components/quick-clock';
import { useClockSync } from '@/features/attendance/hooks/use-clock-sync';
import { liveMinutes } from '@/features/attendance/utils/live';
import { useTimer } from '@/features/time/api/get-timer';
import { QuickTimer } from '@/features/time/components/quick-timer';
import { useHeaderPanel } from '@/hooks/use-header-panel';
import { useMinute } from '@/hooks/use-minute';
import { isApiError } from '@/lib/api-error';
import { usePermission } from '@/lib/authorization';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';

/**
 * Whether the server refuses this part: the account has no employee record to keep time for, or lost the right. The
 * answer stands while it is asked again, when the query itself has forgotten it.
 */
function useRefused({ error, isPending }: Pick<UseQueryResult, 'error' | 'isPending'>): boolean {
  const [refused, setRefused] = useState(false);
  const answer = isApiError(error, 'NOT_FOUND') || isApiError(error, 'FORBIDDEN');
  if (!isPending && answer !== refused) setRefused(answer);
  return refused;
}

/**
 * Working time in the header of every page (docs/adr/0051-fewer-clicks.md): a pill that says whether the person is
 * checked in and today's hours, and its panel to check in and out and to start and stop the timer. Two features side
 * by side, so it is part of the shell.
 */
export function WorkingTime() {
  const { t, i18n } = useTranslation('common');
  const language = i18n.resolvedLanguage ?? 'en';
  const mayRecord = usePermission('attendance.record');
  const mayLog = usePermission('time.log');
  const clock = useAttendanceStatus(mayRecord);
  const timer = useTimer(mayLog);
  useClockSync(clock);
  const now = useMinute(clock.data?.open?.checkInAt);
  const { presence, root, trigger, onBlur, panelId, expanded, toggle, close } = useHeaderPanel();
  const headingId = useId();

  const noClock = useRefused(clock);
  const noTimer = useRefused(timer);
  const hasClock = mayRecord && !noClock;
  const hasTimer = mayLog && !noTimer;
  if (!hasClock && !hasTimer) return null;
  // Keeps its place before the first answer, so the search beside it does not jump.
  if (!(hasClock ? clock : timer).isFetched) return <span className="h-11 w-11 shrink-0 lg:w-28" />;

  const status = hasClock ? clock.data : undefined;
  const open = status?.open;
  const forgotten = open && open.date !== status.today;
  const running = Boolean(timer.data?.timer);
  let text = '';
  if (!hasClock) text = t('workingTime.timer');
  else if (forgotten) text = formatDay(open.date, language, { weekday: 'short' });
  else if (open) text = formatDuration(liveMinutes(status, now));
  else if (status) text = t('workingTime.checkIn');
  const name = [
    t('workingTime.title'),
    text,
    forgotten && t('workingTime.forgotten'),
    running && t('workingTime.timerOn'),
  ];
  const Icon = hasClock ? Clock : Timer;

  return (
    <div ref={root} onBlur={onBlur} className="shrink-0 lg:relative">
      <button
        ref={trigger}
        type="button"
        aria-label={name.filter(Boolean).join(', ')}
        {...expanded}
        onClick={toggle}
        className="group flex min-h-11 min-w-11 items-center justify-center rounded-full"
      >
        <span
          className={cn(
            'flex h-9 items-center justify-center gap-2 rounded-full border border-border bg-surface px-3 text-sm font-semibold whitespace-nowrap tabular-nums transition-colors group-hover:border-brand group-aria-expanded:border-brand',
            !open && 'max-lg:w-9 max-lg:px-0',
          )}
        >
          {open ? (
            <span
              aria-hidden="true"
              className={cn('size-2.5 rounded-full', forgotten ? 'bg-warning' : 'bg-success')}
            />
          ) : (
            <Icon
              className={cn('size-5 lg:size-4', (hasClock || running) && 'text-primary')}
              aria-hidden="true"
            />
          )}
          {text && <span className={cn(!open && 'max-lg:hidden')}>{text}</span>}
          {hasClock && running && <Timer className="size-4 text-primary" aria-hidden="true" />}
        </span>
      </button>
      {presence.mounted && (
        <div
          id={panelId}
          role="dialog"
          aria-labelledby={headingId}
          data-state={presence.state}
          data-clock-panel
          className="motion-pop menu-panel fixed inset-x-2 top-16 z-20 max-h-[calc(100dvh-5rem)] space-y-4 overflow-y-auto p-4 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem]"
        >
          <h2 id={headingId} className="font-semibold">
            {t('workingTime.title')}
          </h2>
          {hasClock && <QuickClock />}
          {hasClock && hasTimer && <hr className="border-border" />}
          {hasTimer && <QuickTimer onLeave={close} />}
        </div>
      )}
    </div>
  );
}
