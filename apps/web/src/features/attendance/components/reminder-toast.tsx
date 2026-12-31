import { BellRing, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { paths } from '@/config/paths';
import { usePresence } from '@/hooks/use-presence';
import { useReminderStore } from '../stores/reminder-store';

/** Stays until dismissed: a reminder that hides itself after a few seconds is easy to miss. */
export function ReminderToast() {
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
