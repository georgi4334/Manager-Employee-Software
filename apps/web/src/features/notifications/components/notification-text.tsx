import { isNotificationType, type NotificationType } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { formatDay, formatDayRange, formatList, formatNumber } from '@/utils/format';

interface NotificationTextProps {
  type: string;
  params: Record<string, unknown>;
}

interface Words {
  /** What happened, including how it turned out. */
  title: string;
  /** The one fact worth knowing before opening it: dates, a task's reference, a project's name. */
  detail?: string;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

const roleNames = (params: Record<string, unknown>): string[] =>
  Array.isArray(params.roleNames)
    ? params.roleNames.filter((name): name is string => typeof name === 'string')
    : [];

/**
 * The words of a notification. The server stores only the type and its parameters; the text is made here, in the
 * user's language. A type this version does not know (a newer server) still gets a sensible generic text.
 */
export function useNotificationText() {
  const { t, i18n } = useTranslation('notifications');
  const language = i18n.resolvedLanguage ?? 'en';

  return ({ type, params }: NotificationTextProps): Words => {
    const day = (value: unknown) => formatDay(str(value), language);
    const range = () => formatDayRange(str(params.startDate), str(params.endDate), language);
    const name = str(params.employeeName);

    const words: Record<NotificationType, () => Words> = {
      'account.roles_changed': () => ({
        title: t('types.account.roles_changed.title'),
        detail: formatList(roleNames(params), language),
      }),
      'leave.requested': () => {
        if (params.autoApproved === true)
          return { title: t('types.leave.requested.titleAuto', { name }), detail: range() };
        const days = typeof params.days === 'number' ? params.days : 0;
        return {
          title: t('types.leave.requested.title', { name }),
          detail: t('types.leave.requested.detail', {
            count: days,
            days: formatNumber(days, language),
            range: range(),
          }),
        };
      },
      'leave.decided': () => ({
        title:
          params.status === 'approved'
            ? t('types.leave.decided.titleApproved')
            : t('types.leave.decided.titleRejected'),
        detail: range(),
      }),
      'leave.cancelled': () => ({
        title:
          params.by === 'approver'
            ? t('types.leave.cancelled.titleApprover')
            : t('types.leave.cancelled.titleEmployee', { name }),
        detail: range(),
      }),
      'attendance.corrected': () => ({
        title:
          params.action === 'created'
            ? t('types.attendance.corrected.titleCreated')
            : params.action === 'deleted'
              ? t('types.attendance.corrected.titleDeleted')
              : t('types.attendance.corrected.titleUpdated'),
        detail: day(params.date),
      }),
      'attendance.reminder': () => ({
        title: t('types.attendance.reminder.title'),
        detail: day(params.date),
      }),
      'attendance.auto_checked_out': () => ({
        title: t('types.attendance.auto_checked_out.title'),
        detail: t('types.attendance.auto_checked_out.detail', {
          date: day(params.date),
          time: str(params.time),
        }),
      }),
      'project.assigned': () => ({
        title: t('types.project.assigned.title'),
        detail: str(params.projectName),
      }),
      'task.assigned': () => ({
        title: t('types.task.assigned.title'),
        detail: str(params.taskKey),
      }),
      'task.commented': () => ({
        title: t('types.task.commented.title'),
        detail: str(params.taskKey),
      }),
      'task.mentioned': () => ({
        title: t('types.task.mentioned.title'),
        detail: str(params.taskKey),
      }),
      'timesheet.decided': () => ({
        title:
          params.decision === 'approved'
            ? t('types.timesheet.decided.titleApproved')
            : t('types.timesheet.decided.titleRejected'),
        detail: t('types.timesheet.decided.detail', { week: day(params.weekStart) }),
      }),
      'time.timer_reminder': () => ({
        title: t('types.time.timer_reminder.title'),
        detail: t('types.time.timer_reminder.detail', { date: day(params.date) }),
      }),
      'goal.assigned': () => ({ title: t('types.goal.assigned.title') }),
      'one_on_one.changed': () => ({
        title:
          params.action === 'cancelled'
            ? t('types.one_on_one.changed.titleCancelled')
            : params.action === 'rescheduled'
              ? t('types.one_on_one.changed.titleRescheduled')
              : t('types.one_on_one.changed.titleScheduled'),
        detail: day(params.date),
      }),
      'one_on_one.reminder': () => ({
        title: t('types.one_on_one.reminder.title'),
        detail: day(params.date),
      }),
      'feedback.received': () => ({ title: t('types.feedback.received.title') }),
      'review.cycle_opened': () => ({ title: t('types.review.cycle_opened.title') }),
      'review.released': () => ({ title: t('types.review.released.title') }),
      'calendar.connected': () => ({ title: t('types.calendar.connected.title') }),
      'calendar.invited': () => ({
        title: t('types.calendar.invited.title'),
        detail: day(params.date),
      }),
      'calendar.response': () => ({
        title:
          params.response === 'declined'
            ? t('types.calendar.response.titleDeclined')
            : params.response === 'tentative'
              ? t('types.calendar.response.titleTentative')
              : t('types.calendar.response.titleAccepted'),
        detail: day(params.date),
      }),
      'calendar.changed': () => ({
        title:
          params.action === 'cancelled'
            ? t('types.calendar.changed.titleCancelled')
            : t('types.calendar.changed.titleUpdated'),
        detail: day(params.date),
      }),
      'calendar.reminder': () => ({
        title: t('types.calendar.reminder.title'),
        detail: day(params.date),
      }),
      'request.received': () => ({ title: t('types.request.received.title') }),
      'request.updated': () => ({ title: t('types.request.updated.title') }),
      'checklist.assigned': () => ({
        title: t('types.checklist.assigned.title', { count: Number(params.count) || 1 }),
      }),
      'checklist.due': () => ({
        title: t('types.checklist.due.title'),
        detail: day(params.date),
      }),
    };
    return isNotificationType(type) ? words[type]() : { title: t('unknown.title') };
  };
}

/** A headline and at most one short detail; what is unread stands out in weight. */
export function NotificationText({
  type,
  params,
  unread = false,
}: NotificationTextProps & { unread?: boolean }) {
  const { title, detail } = useNotificationText()({ type, params });
  return (
    <>
      <span className={unread ? 'block font-semibold' : 'block'}>{title}</span>
      {detail && (
        <span className={unread ? 'line-clamp-3' : 'line-clamp-3 text-muted-foreground'}>
          {detail}
        </span>
      )}
    </>
  );
}
