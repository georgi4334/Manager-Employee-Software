import type { AttendanceStatus } from '@intime/contracts';
import { BellOff, BellRing } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { LEAD_CHOICES, MAX_LEAD, useReminderStore } from '../stores/reminder-store';
import { targetReachedAt } from '../utils/live';
import { askToNotify, canNotify, earlier } from '../utils/reminder';

/** Sets the reminder for the end of the day, or says when it goes off and takes it away again. */
export function ReminderControl({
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
