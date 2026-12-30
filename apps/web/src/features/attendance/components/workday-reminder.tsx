import type { AttendanceStatus } from '@intime/contracts';
import { BellOff, BellRing, ChevronRight, LogOut, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { paths } from '@/config/paths';
import { usePresence } from '@/hooks/use-presence';
import { cn } from '@/utils/cn';
import { useSetAutoCheckout } from '../api/set-auto-checkout';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';
import {
  LEAD_CHOICES,
  MAX_LEAD,
  REMINDER_STORAGE_KEY,
  reloadReminderState,
  useReminderStore,
} from '../stores/reminder-store';
import { targetReachedAt } from '../utils/live';

/** A reminder found more than this late (the app was closed) is dropped instead of going off long after. */
const STALE_MS = 30 * 60_000;
/** `setTimeout` takes at most ~24.8 days; a day is far below, this only guards odd stored values. */
const MAX_DELAY_MS = 2_147_483_647;
const TAG = 'intime-workday-reminder';

const canNotify = () => typeof Notification !== 'undefined';

/** Asks once, from the click that sets the reminder; a refusal or no support leaves the in-app reminder. */
async function askToNotify(): Promise<void> {
  if (!canNotify() || Notification.permission !== 'default') return;
  try {
    await Notification.requestPermission();
  } catch {
    // older browsers only take a callback; the in-app reminder still works
  }
}

/**
 * Lives in the app shell so the reminder goes off on any page while InTime is open: one timeout to the moment (plus a
 * check when the tab comes back to the front, as background tabs may fire late), then a system notification if the
 * person allowed them and always an in-app message.
 */
export function WorkdayReminderWatcher() {
  const { t } = useTranslation('attendance');
  const reminder = useReminderStore((s) => s.reminder);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === REMINDER_STORAGE_KEY || event.key === null) reloadReminderState();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    if (!reminder) return;
    const at = Date.parse(reminder.at);
    const check = () => {
      const late = Date.now() - at;
      if (late < 0) return false;
      const { fire, cancel } = useReminderStore.getState();
      if (late > STALE_MS) {
        cancel();
        return true;
      }
      if (canNotify() && Notification.permission === 'granted') {
        try {
          // the same tag in several tabs shows one notification
          const lead = useReminderStore.getState().reminder?.lead ?? 0;
          new Notification(
            lead > 0 ? t('reminder.titleSoon', { count: lead }) : t('reminder.title'),
            { body: t('reminder.endsAt', { time: reminder.time }), tag: TAG },
          );
        } catch {
          // some mobile browsers only notify from a service worker; the in-app message follows anyway
        }
      }
      fire();
      return true;
    };
    if (check()) return;
    const timer = setTimeout(check, Math.min(MAX_DELAY_MS, at - Date.now()));
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reminder, t]);

  return <ReminderToast />;
}

/** Stays until dismissed: a reminder that hides itself after a few seconds is easy to miss. */
function ReminderToast() {
  const { t } = useTranslation('attendance');
  const due = useReminderStore((s) => s.due);
  const dismiss = useReminderStore((s) => s.dismiss);
  const presence = usePresence(due !== null);
  if (!presence.mounted) return null;
  return (
    <div
      role="alert"
      data-state={presence.state}
      className="motion-toast fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-50 mx-auto flex max-w-sm items-center gap-3 rounded-xl glass p-2 pl-4"
    >
      <BellRing className="size-5 shrink-0 text-info" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        {due && (
          <>
            <p className="font-medium">
              {due.lead > 0 ? t('reminder.titleSoon', { count: due.lead }) : t('reminder.title')}
            </p>
            <p className="text-muted-foreground">{t('reminder.endsAt', { time: due.time })}</p>
          </>
        )}
      </div>
      <Link
        to={paths.attendance.getHref()}
        onClick={dismiss}
        className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-primary hover:bg-surface-muted"
      >
        {t('reminder.open')}
      </Link>
      <button
        type="button"
        aria-label={t('reminder.dismiss')}
        onClick={dismiss}
        className="flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

/** `HH:MM` minus whole minutes on the workspace clock (the reminder's own time on the card). */
function earlier(time: string, minutes: number): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const total = (((h * 60 + m - minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * The end of the day on the Today card while checked in (ADR 0009): a reminder at, or a chosen number of minutes
 * before, the moment the 8 hours are done (in this browser), and the switch that checks the record out by itself at
 * that moment (on the server). Shown only while the 8 hours are still ahead today, or something is set.
 */
export function EndOfDay({
  status,
  target,
  viewedAt,
}: {
  status: Pick<AttendanceStatus, 'today' | 'open' | 'minutes' | 'autoCheckout'>;
  target: number;
  viewedAt: Date;
}) {
  const { t } = useTranslation('attendance');
  const reach = targetReachedAt(status, target, viewedAt);
  const auto = status.autoCheckout ?? null;
  const reminder = useReminderStore((s) => s.reminder);
  const arm = useReminderStore((s) => s.arm);
  const [open, setOpen] = useState(false);
  const armed = reminder !== null && reminder.recordId === status.open?.id;
  const reachAt =
    reach && armed ? new Date(reach.at.getTime() - reminder.lead * 60_000).toISOString() : null;

  // records typed in or changed move the moment: keep a set reminder in step with today's total, dialog open or not
  useEffect(() => {
    if (armed && reach && reachAt && reachAt !== reminder.at) {
      arm({ ...reminder, at: reachAt, time: reach.time });
    }
  }, [armed, reach, reachAt, reminder, arm]);

  if (!status.open || (!reach && !auto && !armed)) return null;
  const end = auto?.time ?? reach?.time ?? reminder?.time ?? '';
  const parts = [
    armed ? t('endOfDay.reminderAt', { time: earlier(reminder.time, reminder.lead) }) : null,
    auto ? t('endOfDay.autoAt', { time: auto.time }) : null,
  ].filter((part): part is string => part !== null);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="glass glass-hover flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left sm:w-auto"
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full',
            parts.length > 0
              ? 'bg-info text-info-foreground'
              : 'bg-secondary text-muted-foreground',
          )}
        >
          <BellRing className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{t('endOfDay.open')}</span>
          <span className="block text-xs text-muted-foreground">
            {parts.length > 0 ? parts.join(' · ') : t('endOfDay.nothingSet', { time: end })}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('endOfDay.title')}
        subtitle={end ? t('endOfDay.subtitle', { time: end }) : undefined}
      >
        <div className="space-y-4">
          <ReminderControl status={status} target={target} reach={reach} viewedAt={viewedAt} />
          {(reach || auto) && <AutoCheckoutSwitch time={end} on={Boolean(auto)} />}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t('endOfDay.done')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function ReminderControl({
  status,
  target,
  reach,
  viewedAt,
}: {
  status: Pick<AttendanceStatus, 'today' | 'open' | 'minutes' | 'autoCheckout'>;
  target: number;
  reach: ReturnType<typeof targetReachedAt>;
  viewedAt: Date;
}) {
  const { t } = useTranslation('attendance');
  const reminder = useReminderStore((s) => s.reminder);
  const lead = useReminderStore((s) => s.lead);
  const setLead = useReminderStore((s) => s.setLead);
  const arm = useReminderStore((s) => s.arm);
  const cancel = useReminderStore((s) => s.cancel);
  const [custom, setCustom] = useState(() => !(LEAD_CHOICES as readonly number[]).includes(lead));
  const [customText, setCustomText] = useState(String(lead || 5));
  const recordId = status.open?.id;
  const armed = reminder !== null && reminder.recordId === recordId;

  if (armed) {
    const system = canNotify() && Notification.permission === 'granted';
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <BellRing className="size-5 shrink-0 text-info" aria-hidden="true" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">
            {t('reminder.armed', { time: earlier(reminder.time, reminder.lead) })}
          </p>
          <p className="text-muted-foreground">
            {reminder.lead > 0 &&
              `${t('reminder.leadNote', { count: reminder.lead, time: reminder.time })} `}
            {system ? t('reminder.hintSystem') : t('reminder.hintInApp')}
          </p>
        </div>
        <Button variant="ghost" onClick={cancel}>
          <BellOff className="size-4" aria-hidden="true" />
          {t('reminder.cancel')}
        </Button>
      </div>
    );
  }
  if (!reach || !recordId) return null;

  const customLead = Number(customText);
  const customValid =
    /^\d{1,3}$/.test(customText.trim()) && customLead >= 1 && customLead <= MAX_LEAD;
  const chosen = custom ? (customValid ? customLead : null) : lead;
  const goesOff = chosen === null ? null : new Date(reach.at.getTime() - chosen * 60_000);
  const passed = goesOff !== null && goesOff.getTime() <= viewedAt.getTime();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-44 flex-1">
          <Field label={t('reminder.when')}>
            {(field) => (
              <Select
                {...field}
                value={custom ? 'custom' : String(lead)}
                onChange={(e) => {
                  if (e.target.value === 'custom') {
                    setCustom(true);
                    return;
                  }
                  setCustom(false);
                  setLead(Number(e.target.value));
                }}
              >
                {LEAD_CHOICES.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes === 0
                      ? t('reminder.atEnd', { time: reach.time })
                      : t('reminder.before', { count: minutes })}
                  </option>
                ))}
                <option value="custom">{t('reminder.custom')}</option>
              </Select>
            )}
          </Field>
        </div>
        {custom && (
          <div className="w-36">
            <Field
              label={t('reminder.customMinutes')}
              error={customValid ? undefined : t('reminder.customInvalid', { max: MAX_LEAD })}
            >
              {(field) => (
                <Input
                  {...field}
                  inputMode="numeric"
                  value={customText}
                  onChange={(e) => {
                    setCustomText(e.target.value);
                    const value = Number(e.target.value);
                    if (Number.isInteger(value) && value >= 1 && value <= MAX_LEAD) setLead(value);
                  }}
                />
              )}
            </Field>
          </div>
        )}
        <Button
          variant="secondary"
          className="w-full sm:w-auto"
          disabled={chosen === null || passed}
          onClick={async () => {
            if (chosen === null) return;
            await askToNotify();
            // the page may have sat in front for a while: measure from the click
            const now = targetReachedAt(status, target, new Date());
            if (!now) return;
            const at = new Date(now.at.getTime() - chosen * 60_000);
            if (at.getTime() <= Date.now()) return;
            arm({ recordId, at: at.toISOString(), time: now.time, lead: chosen });
          }}
        >
          <BellRing className="size-4" aria-hidden="true" />
          {t('reminder.set', { time: earlier(reach.time, chosen ?? 0) })}
        </Button>
      </div>
      {passed && <p className="text-sm text-muted-foreground">{t('reminder.passed')}</p>}
    </div>
  );
}

/** On the server: the record ends exactly when the 8 hours are done, also with InTime closed. */
function AutoCheckoutSwitch({ time, on }: { time: string; on: boolean }) {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const mutation = useSetAutoCheckout();
  const hintId = useId();
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-describedby={hintId}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(!on)}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left disabled:opacity-60"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-medium">
            <LogOut className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {t('endOfDay.auto', { time })}
          </span>
          <span id={hintId} className="block pl-6 text-xs text-muted-foreground">
            {on ? t('endOfDay.autoOn', { time }) : t('endOfDay.autoHint')}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={cn(
            'relative h-7 w-12 shrink-0 rounded-full border transition-colors',
            on ? 'border-primary bg-primary' : 'border-muted-foreground/60 bg-surface-muted',
          )}
        >
          <span
            className={cn(
              'absolute left-0.5 top-0.5 size-5 rounded-full shadow-card transition-transform',
              on ? 'translate-x-5 bg-primary-foreground' : 'bg-muted-foreground',
            )}
          />
        </span>
      </button>
      {mutation.isError && <Alert tone="danger">{errors.apiError(mutation.error)}</Alert>}
    </div>
  );
}
