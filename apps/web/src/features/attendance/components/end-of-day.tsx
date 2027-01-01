import type { AttendanceStatus } from '@intime/contracts';
import { BellRing, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/utils/cn';
import { useReminderStore } from '../stores/reminder-store';
import { targetReachedAt } from '../utils/live';
import { earlier } from '../utils/reminder';
import { AutoCheckoutSwitch } from './auto-checkout-switch';
import { ReminderControl } from './reminder-control';

/**
 * The end of the day on the Today card while checked in (ADR 0009): a reminder at, or a chosen number of minutes
 * before, the moment the 8 hours are done (in this browser), and the switch that checks the record out by itself at
 * that moment (on the server). Shown only while the 8 hours are still ahead today, or something is set; an open dialog
 * stays when they are reached and says so.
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

  if (!status.open || (!reach && !auto && !armed && !open)) return null;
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
            {parts.join(' · ') ||
              (end ? t('endOfDay.nothingSet', { time: end }) : t('reminder.title'))}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('endOfDay.title')}
        subtitle={end ? t('endOfDay.subtitle', { time: end }) : t('reminder.title')}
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
