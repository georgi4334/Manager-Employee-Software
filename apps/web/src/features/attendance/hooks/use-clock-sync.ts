import type { AttendanceStatus } from '@intime/contracts';
import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useReminderStore } from '../stores/reminder-store';

/** `setTimeout` takes at most ~24.8 days and would fire a longer wait at once. */
const MAX_DELAY_MS = 2_147_483_647;

/**
 * What follows from the open record, on whatever page the person is: the header calls this, because it is on all of
 * them (docs/adr/0051-fewer-clicks.md).
 */
export function useClockSync({
  data,
  dataUpdatedAt,
  refetch,
}: Pick<UseQueryResult<AttendanceStatus>, 'data' | 'dataUpdatedAt' | 'refetch'>) {
  const reminder = useReminderStore((s) => s.reminder);
  const cancelReminder = useReminderStore((s) => s.cancel);

  // Checked out, here or elsewhere: a reminder for that record has nothing left to wait for. All tabs share the
  // reminder, so a tab that knows an older status than the reminder asks first: the record may be a new one.
  const openId = data ? (data.open?.id ?? null) : undefined;
  const reminderSeenAt = useRef(0);
  useEffect(() => {
    reminderSeenAt.current = Date.now();
  }, [reminder]);
  useEffect(() => {
    if (!reminder || openId === undefined || reminder.recordId === openId) return;
    if (dataUpdatedAt >= reminderSeenAt.current) cancelReminder();
    else void refetch();
  }, [reminder, openId, dataUpdatedAt, cancelReminder, refetch]);

  // The record checks out by itself at its moment: read the status again right after it, once.
  const autoAt = data?.autoCheckout?.at;
  useEffect(() => {
    if (!autoAt) return;
    const wait = Date.parse(autoAt) - Date.now() + 1000;
    if (wait > MAX_DELAY_MS) return;
    const timer = setTimeout(() => void refetch(), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [autoAt, refetch]);
}
