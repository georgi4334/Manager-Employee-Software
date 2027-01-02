import {
  NOTIFICATION_CHANNELS,
  isNotificationType,
  type NotificationChannel,
  type NotificationPreference,
} from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { paths } from '@/config/paths';
import { usePreferences } from '@/features/notifications/api/get-preferences';
import { useUpdatePreference } from '@/features/notifications/api/update-preference';
import { useMessages } from '@/hooks/use-messages';

/** Name of a notification type for the settings page; unknown (newer) types get a generic name. */
function useTypeTitle() {
  const { t } = useTranslation(['notifications', 'common']);
  return (type: string): string => {
    switch (type) {
      case 'account.roles_changed':
        return t('types.account.roles_changed.settingsTitle');
      case 'leave.requested':
        return t('types.leave.requested.settingsTitle');
      case 'leave.decided':
        return t('types.leave.decided.settingsTitle');
      case 'leave.cancelled':
        return t('types.leave.cancelled.settingsTitle');
      case 'attendance.corrected':
        return t('types.attendance.corrected.settingsTitle');
      case 'project.assigned':
        return t('types.project.assigned.settingsTitle');
      case 'task.assigned':
        return t('types.task.assigned.settingsTitle');
      case 'task.commented':
        return t('types.task.commented.settingsTitle');
      case 'task.mentioned':
        return t('types.task.mentioned.settingsTitle');
      case 'calendar.connected':
        return t('types.calendar.connected.settingsTitle');
      case 'calendar.invited':
        return t('types.calendar.invited.settingsTitle');
      case 'calendar.response':
        return t('types.calendar.response.settingsTitle');
      case 'calendar.reminder':
        return t('types.calendar.reminder.settingsTitle');
      case 'calendar.changed':
        return t('types.calendar.changed.settingsTitle');
      case 'goal.assigned':
        return t('types.goal.assigned.settingsTitle');
      case 'one_on_one.changed':
        return t('types.one_on_one.changed.settingsTitle');
      case 'one_on_one.reminder':
        return t('types.one_on_one.reminder.settingsTitle');
      case 'feedback.received':
        return t('types.feedback.received.settingsTitle');
      case 'request.received':
        return t('types.request.received.settingsTitle');
      case 'request.updated':
        return t('types.request.updated.settingsTitle');
      case 'checklist.assigned':
        return t('types.checklist.assigned.settingsTitle');
      case 'checklist.due':
        return t('types.checklist.due.settingsTitle');
      case 'review.cycle_opened':
        return t('types.review.cycle_opened.settingsTitle');
      case 'review.released':
        return t('types.review.released.settingsTitle');
      case 'timesheet.decided':
        return t('types.timesheet.decided.settingsTitle');
      case 'attendance.reminder':
        return t('types.attendance.reminder.settingsTitle');
      case 'attendance.auto_checked_out':
        return t('types.attendance.auto_checked_out.settingsTitle');
      case 'time.timer_reminder':
        return t('types.time.timer_reminder.settingsTitle');
      default:
        return t('unknown.title');
    }
  };
}

export default function NotificationSettingsPage() {
  const { t } = useTranslation(['notifications', 'common']);
  const typeTitle = useTypeTitle();
  const messages = useMessages();
  const preferences = usePreferences();
  const update = useUpdatePreference();

  const toggle = (preference: NotificationPreference, channel: NotificationChannel) => {
    const state = preference.channels[channel];
    if (state.locked || !isNotificationType(preference.type)) return;
    update.mutate({ type: preference.type, channel, enabled: !state.enabled });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <BackLink to={paths.notifications.list.getHref()}>{t('backToInbox')}</BackLink>
      <h1 className="text-2xl font-semibold">{t('settingsTitle')}</h1>
      <p className="text-sm text-muted-foreground">{t('settingsIntro')}</p>

      {update.isError && <Alert tone="danger">{messages.apiError(update.error)}</Alert>}
      {preferences.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('common:loading')}
        </p>
      )}
      {preferences.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{messages.apiError(preferences.error)}</Alert>
          <Button onClick={() => void preferences.refetch()}>{t('common:retry')}</Button>
        </Card>
      )}

      {preferences.data?.map((preference) => (
        <Card key={preference.type} className="space-y-3">
          <TypeHeading type={preference.type} />
          <ul className="divide-y divide-border">
            {NOTIFICATION_CHANNELS.map((channel) => {
              const state = preference.channels[channel];
              const label = t(`channels.${channel}`);
              return (
                <li key={channel} className="flex min-h-11 items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{label}</span>
                    {state.locked && (
                      <span className="block text-xs text-muted-foreground">{t('required')}</span>
                    )}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.enabled}
                    aria-label={t('switchLabel', {
                      channel: label,
                      type: typeTitle(preference.type),
                    })}
                    disabled={state.locked || update.isPending}
                    onClick={() => toggle(preference, channel)}
                    className="relative h-7 w-12 shrink-0 rounded-full border border-border bg-surface-muted transition-colors disabled:opacity-60 aria-checked:border-primary aria-checked:bg-primary"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-surface shadow-card transition-transform ${state.enabled ? 'translate-x-5' : ''}`}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function TypeHeading({ type }: { type: string }) {
  const { t } = useTranslation('notifications');
  const texts = (() => {
    switch (type) {
      case 'account.roles_changed':
        return [
          t('types.account.roles_changed.settingsTitle'),
          t('types.account.roles_changed.settingsHelp'),
        ];
      case 'leave.requested':
        return [t('types.leave.requested.settingsTitle'), t('types.leave.requested.settingsHelp')];
      case 'leave.decided':
        return [t('types.leave.decided.settingsTitle'), t('types.leave.decided.settingsHelp')];
      case 'leave.cancelled':
        return [t('types.leave.cancelled.settingsTitle'), t('types.leave.cancelled.settingsHelp')];
      case 'project.assigned':
        return [
          t('types.project.assigned.settingsTitle'),
          t('types.project.assigned.settingsHelp'),
        ];
      case 'task.assigned':
        return [t('types.task.assigned.settingsTitle'), t('types.task.assigned.settingsHelp')];
      case 'task.commented':
        return [t('types.task.commented.settingsTitle'), t('types.task.commented.settingsHelp')];
      case 'task.mentioned':
        return [t('types.task.mentioned.settingsTitle'), t('types.task.mentioned.settingsHelp')];
      case 'calendar.connected':
        return [
          t('types.calendar.connected.settingsTitle'),
          t('types.calendar.connected.settingsHelp'),
        ];
      case 'calendar.invited':
        return [
          t('types.calendar.invited.settingsTitle'),
          t('types.calendar.invited.settingsHelp'),
        ];
      case 'calendar.response':
        return [
          t('types.calendar.response.settingsTitle'),
          t('types.calendar.response.settingsHelp'),
        ];
      case 'calendar.reminder':
        return [
          t('types.calendar.reminder.settingsTitle'),
          t('types.calendar.reminder.settingsHelp'),
        ];
      case 'calendar.changed':
        return [
          t('types.calendar.changed.settingsTitle'),
          t('types.calendar.changed.settingsHelp'),
        ];
      case 'goal.assigned':
        return [t('types.goal.assigned.settingsTitle'), t('types.goal.assigned.settingsHelp')];
      case 'review.cycle_opened':
        return [
          t('types.review.cycle_opened.settingsTitle'),
          t('types.review.cycle_opened.settingsHelp'),
        ];
      case 'review.released':
        return [t('types.review.released.settingsTitle'), t('types.review.released.settingsHelp')];
      case 'feedback.received':
        return [
          t('types.feedback.received.settingsTitle'),
          t('types.feedback.received.settingsHelp'),
        ];
      case 'request.received':
        return [
          t('types.request.received.settingsTitle'),
          t('types.request.received.settingsHelp'),
        ];
      case 'request.updated':
        return [t('types.request.updated.settingsTitle'), t('types.request.updated.settingsHelp')];
      case 'checklist.assigned':
        return [
          t('types.checklist.assigned.settingsTitle'),
          t('types.checklist.assigned.settingsHelp'),
        ];
      case 'checklist.due':
        return [t('types.checklist.due.settingsTitle'), t('types.checklist.due.settingsHelp')];
      case 'one_on_one.changed':
        return [
          t('types.one_on_one.changed.settingsTitle'),
          t('types.one_on_one.changed.settingsHelp'),
        ];
      case 'one_on_one.reminder':
        return [
          t('types.one_on_one.reminder.settingsTitle'),
          t('types.one_on_one.reminder.settingsHelp'),
        ];
      case 'attendance.reminder':
        return [
          t('types.attendance.reminder.settingsTitle'),
          t('types.attendance.reminder.settingsHelp'),
        ];
      case 'attendance.auto_checked_out':
        return [
          t('types.attendance.auto_checked_out.settingsTitle'),
          t('types.attendance.auto_checked_out.settingsHelp'),
        ];
      case 'time.timer_reminder':
        return [
          t('types.time.timer_reminder.settingsTitle'),
          t('types.time.timer_reminder.settingsHelp'),
        ];
      case 'timesheet.decided':
        return [
          t('types.timesheet.decided.settingsTitle'),
          t('types.timesheet.decided.settingsHelp'),
        ];
      case 'attendance.corrected':
        return [
          t('types.attendance.corrected.settingsTitle'),
          t('types.attendance.corrected.settingsHelp'),
        ];
      default:
        return null;
    }
  })();
  if (!texts) return <CardTitle>{t('unknown.title')}</CardTitle>;
  return (
    <div>
      <CardTitle>{texts[0]}</CardTitle>
      <p className="text-sm text-muted-foreground">{texts[1]}</p>
    </div>
  );
}
