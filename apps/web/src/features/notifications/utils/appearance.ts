import {
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  ClipboardList,
  Clock,
  ListChecks,
  PackageOpen,
  MessageSquareText,
  MessagesSquare,
  Target,
  Timer,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationArea } from './feed';

/** What a notification is about, as a picture. */
export const AREA_ICON: Record<NotificationArea, LucideIcon> = {
  leave: CalendarOff,
  attendance: Clock,
  time: Timer,
  timesheet: CalendarCheck,
  task: ListChecks,
  project: Briefcase,
  calendar: CalendarDays,
  goal: Target,
  review: ClipboardCheck,
  feedback: MessageSquareText,
  one_on_one: MessagesSquare,
  checklist: ClipboardList,
  request: PackageOpen,
  account: UserCog,
  other: Bell,
};

export type NotificationTone = 'success' | 'danger' | 'warning' | 'neutral';

/** How it turned out; the headline always says the same in words, the colour only repeats it. */
export function notificationTone(type: string, params: Record<string, unknown>): NotificationTone {
  switch (type) {
    case 'leave.decided':
      return params.status === 'approved' ? 'success' : 'danger';
    case 'timesheet.decided':
      return params.decision === 'approved' ? 'success' : 'danger';
    case 'calendar.response':
      if (params.response === 'declined') return 'danger';
      return params.response === 'tentative' ? 'neutral' : 'success';
    case 'leave.cancelled':
      return 'danger';
    case 'calendar.changed':
    case 'one_on_one.changed':
      return params.action === 'cancelled' ? 'danger' : 'neutral';
    case 'attendance.reminder':
    case 'time.timer_reminder':
    case 'calendar.reminder':
    case 'one_on_one.reminder':
    case 'checklist.due':
      return 'warning';
    default:
      return 'neutral';
  }
}

export const TONE_CLASS: Record<NotificationTone, string> = {
  success: 'bg-success text-success-foreground',
  danger: 'bg-danger text-danger-foreground',
  warning: 'bg-warning text-warning-foreground',
  neutral: 'bg-accent text-accent-foreground ring-1 ring-inset ring-primary/25',
};
