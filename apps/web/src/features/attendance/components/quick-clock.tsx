import { ATTENDANCE_MODES, formatDuration } from '@intime/contracts';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SkeletonGroup, SkeletonLines } from '@/components/ui/skeleton';
import { useMinute } from '@/hooks/use-minute';
import { useTapGuard } from '@/hooks/use-tap-guard';
import { formatDay } from '@/utils/format';
import { useCheckIn } from '../api/check-in';
import { useCheckOut } from '../api/check-out';
import { useAttendanceStatus } from '../api/get-attendance-status';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';
import { liveMinutes } from '../utils/live';
import { MODE_ICON, useDuration } from './record-row';

/**
 * Attendance in the working-time panel of the header (docs/adr/0051-fewer-clicks.md): one button per place to check in
 * with, or since when and where the person is working, and Check out.
 */
export function QuickClock() {
  const { t, i18n } = useTranslation(['attendance', 'common']);
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useAttendanceErrors();
  const duration = useDuration();
  const status = useAttendanceStatus();
  const now = useMinute(status.data?.open?.checkInAt);
  const checkIn = useCheckIn();
  const checkOut = useCheckOut();
  const busy = useTapGuard(checkIn.isPending || checkOut.isPending);
  const section = useRef<HTMLElement>(null);
  const headingId = useId();
  // The button that was pressed is gone or off afterwards: the focus stays in this part of the panel.
  const keepFocus = { onSettled: () => section.current?.focus({ preventScroll: true }) };

  if (!status.data) {
    return status.isError ? (
      <div className="space-y-3">
        <Alert tone="danger">{errors.apiError(status.error)}</Alert>
        <Button variant="secondary" onClick={() => void status.refetch()}>
          {t('common:retry')}
        </Button>
      </div>
    ) : (
      <SkeletonGroup label={t('loading')}>
        <SkeletonLines lines={2} />
      </SkeletonGroup>
    );
  }

  const { open, today } = status.data;
  const minutes = liveMinutes(status.data, now);
  const heading = 'min-w-0 break-words text-sm font-semibold';
  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="space-y-3 outline-none"
    >
      {open ? (
        <>
          {open.date === today ? (
            <div className="flex items-baseline justify-between gap-3">
              <h3 id={headingId} className={heading}>
                {t('clock.working', { start: open.startTime, mode: t(`mode.${open.mode}`) })}
              </h3>
              <p className="flex shrink-0 items-baseline gap-1.5 text-sm text-muted-foreground">
                {t('quick.today')}
                <span className="text-xl font-semibold tabular-nums text-foreground">
                  {formatDuration(minutes)}
                </span>
              </p>
            </div>
          ) : (
            <h3 id={headingId} className={heading}>
              {t('quick.openSince', {
                day: formatDay(open.date, language, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                }),
                start: open.startTime,
                mode: t(`mode.${open.mode}`),
              })}
            </h3>
          )}
          {checkOut.isError && <Alert tone="danger">{errors.apiError(checkOut.error)}</Alert>}
          <Button
            className="w-full"
            disabled={busy}
            onClick={() => {
              checkIn.reset(); // an old refusal must not come back with the next change
              checkOut.mutate({}, keepFocus);
            }}
          >
            {t('clock.checkOut')}
          </Button>
        </>
      ) : (
        <>
          <h3 id={headingId} className={heading}>
            {t('clock.checkIn')}
          </h3>
          {checkIn.isError && <Alert tone="danger">{errors.apiError(checkIn.error)}</Alert>}
          <div className="grid grid-cols-3 gap-2">
            {ATTENDANCE_MODES.map((mode) => {
              const Icon = MODE_ICON[mode];
              return (
                <Button
                  key={mode}
                  variant="secondary"
                  className="flex-col gap-1.5 px-1 py-3 max-[359px]:text-xs"
                  disabled={busy}
                  onClick={() => {
                    checkOut.reset();
                    checkIn.mutate({ mode }, keepFocus);
                  }}
                >
                  <Icon className="size-5 text-primary" aria-hidden="true" />
                  <span className="max-w-full break-words">{t(`mode.${mode}`)}</span>
                </Button>
              );
            })}
          </div>
          {minutes > 0 && (
            <p className="text-sm text-muted-foreground">
              {t('today.total', { duration: duration(minutes) })}
            </p>
          )}
        </>
      )}
    </section>
  );
}
