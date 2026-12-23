import {
  ATTENDANCE_MODES,
  attendanceDayLevel,
  attendanceTarget,
  type AttendanceMode,
} from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePermission } from '@/features/auth/permissions';
import { isApiError } from '@/shared/api/api-error';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardTitle } from '@/shared/ui/card';
import { Field } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Select } from '@/shared/ui/select';
import { formatDay } from '@/shared/lib/format';
import { useViewedAt } from '@/shared/lib/use-viewed-at';
import { useAttendanceStatus, useCheckIn, useCheckOut } from './hooks';
import { LevelPill } from './DayProgress';
import { DayRibbon } from './DayRibbon';
import { liveMinutes } from './live';
import { RecordForm } from './RecordForm';
import { RecordRow, useDuration } from './RecordRow';
import { useAttendanceErrors } from './use-attendance-errors';

/**
 * Check in and out and today's records. While a record is open, the total and the ribbon count up to the moment the
 * page is looked at (`useViewedAt`: on open and when it comes back to the front), not on a timer. Typing in a forgotten
 * period needs `attendance.correct` (ADR 0009; the server decides, hiding the button is cosmetic).
 */
export function TodayTab() {
  const { t, i18n } = useTranslation('attendance');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useAttendanceErrors();
  const duration = useDuration();
  const status = useAttendanceStatus();
  const viewedAt = useViewedAt();
  const canCorrect = usePermission('attendance.correct');
  const [adding, setAdding] = useState(false);

  if (status.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('loading')}
      </p>
    );
  }
  if (status.isError) {
    return isApiError(status.error, 'NOT_FOUND') ? (
      <Alert tone="info">{t('noRecord')}</Alert>
    ) : (
      <Alert tone="danger">{errors.apiError(status.error)}</Alert>
    );
  }

  const { today, open, records } = status.data;
  const minutes = liveMinutes(status.data, viewedAt);
  const target = attendanceTarget(today);
  const level = attendanceDayLevel(minutes, { open: Boolean(open), target });
  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CardTitle>{formatDay(today, language, { dateStyle: 'full' })}</CardTitle>
          {(records.length > 0 || open) && <LevelPill level={level} />}
        </div>
        <p className="text-xl font-semibold tabular-nums">
          {t('today.total', { duration: duration(minutes) })}
        </p>
        <DayRibbon records={records} minutes={minutes} level={level} target={target} />
        {open ? <ClockOut since={open.startTime} mode={open.mode} /> : <ClockIn />}
      </Card>

      <section className="space-y-2" aria-labelledby="today-records">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="today-records" className="text-base font-semibold">
            {t('today.records')}
          </h2>
          {canCorrect && !adding && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden="true" />
              {t('form.addTitle')}
            </Button>
          )}
        </div>
        {adding && (
          <Card className="space-y-3">
            <CardTitle>{t('form.addTitle')}</CardTitle>
            <p className="text-sm text-muted-foreground">{t('form.addHint')}</p>
            <RecordForm defaultDate={today} onDone={() => setAdding(false)} />
          </Card>
        )}
        {records.length === 0 ? (
          <Card>
            <p className="text-center text-sm text-muted-foreground">{t('today.empty')}</p>
          </Card>
        ) : (
          <Card className="py-1">
            <ul className="divide-y divide-border" aria-label={t('today.records')}>
              {records.map((record) => (
                <RecordRow key={record.id} record={record} />
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}

function ClockIn() {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const checkIn = useCheckIn();
  const [mode, setMode] = useState<AttendanceMode>('office');
  const [note, setNote] = useState('');
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('clock.notIn')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('form.mode')}>
          {(field) => (
            <Select
              {...field}
              value={mode}
              onChange={(e) => setMode(e.target.value as AttendanceMode)}
            >
              {ATTENDANCE_MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`mode.${m}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('form.note')}>
          {(field) => (
            <Input
              {...field}
              value={note}
              maxLength={200}
              autoComplete="off"
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
      </div>
      {checkIn.isError && <Alert tone="danger">{errors.apiError(checkIn.error)}</Alert>}
      <Button
        className="w-full sm:w-auto"
        disabled={checkIn.isPending}
        onClick={() =>
          checkIn.mutate(
            { mode, ...(note.trim() ? { note: note.trim() } : {}) },
            { onSuccess: () => setNote('') },
          )
        }
      >
        {t('clock.checkIn')}
      </Button>
    </div>
  );
}

function ClockOut({ since, mode }: { since: string; mode: AttendanceMode }) {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const checkOut = useCheckOut();
  return (
    <div className="space-y-3">
      <p className="font-medium">{t('clock.working', { start: since, mode: t(`mode.${mode}`) })}</p>
      {checkOut.isError && <Alert tone="danger">{errors.apiError(checkOut.error)}</Alert>}
      <Button
        className="w-full sm:w-auto"
        disabled={checkOut.isPending}
        onClick={() => checkOut.mutate({})}
      >
        {t('clock.checkOut')}
      </Button>
    </div>
  );
}
