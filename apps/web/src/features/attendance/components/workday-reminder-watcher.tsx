import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  REMINDER_STORAGE_KEY,
  reloadReminderState,
  useReminderStore,
} from '../stores/reminder-store';
import { canNotify } from '../utils/reminder';
import { ReminderToast } from './reminder-toast';

/** A reminder found more than this late (the app was closed) is dropped instead of going off long after. */
const STALE_MS = 30 * 60_000;
/** `setTimeout` takes at most ~24.8 days; a day is far below, this only guards odd stored values. */
const MAX_DELAY_MS = 2_147_483_647;
const TAG = 'intime-workday-reminder';

/**
 * Lives in the app shell so the reminder goes off on any page while InTime is open: a timeout to the moment (plus a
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
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(
        () => {
          // A timer and the clock are not the same: one that is early waits for the rest, or nothing would ever go off.
          if (!check()) wait();
        },
        Math.min(MAX_DELAY_MS, Math.max(1, at - Date.now())),
      );
    };
    wait();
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
