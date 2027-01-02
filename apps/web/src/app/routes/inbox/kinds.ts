import {
  type LucideIcon,
  CalendarOff,
  Timer,
  ClipboardCheck,
  ListTodo,
  MessageSquareWarning,
  CalendarCheck,
  PackageOpen,
} from 'lucide-react';
import type { InboxKind, InboxItem } from '@/app/inbox/use-inbox';
import { paths } from '@/config/paths';

/** Where each group leads, named by the menu entry and the tab label (`<ns>:tabs.<name>`, see app/sections.ts). */
export const GROUP: Record<InboxKind, { icon: LucideIcon; to: string; crumbs: readonly string[] }> =
  {
    leave: {
      icon: CalendarOff,
      to: paths.leave.getHref({ tab: 'approvals' }),
      crumbs: ['nav:leave', 'leave:tabs.approvals'],
    },
    timesheet: {
      icon: Timer,
      to: paths.time.getHref({ tab: 'approvals' }),
      crumbs: ['nav:time', 'time:tabs.approvals'],
    },
    request: {
      icon: PackageOpen,
      to: paths.requests.getHref({ tab: 'handle' }),
      crumbs: ['nav:requests', 'requests:tabs.handle'],
    },
    review: { icon: ClipboardCheck, to: paths.reviews.list.getHref(), crumbs: ['nav:reviews'] },
    checklist: { icon: ListTodo, to: paths.checklists.list.getHref(), crumbs: ['nav:checklists'] },
    feedback: {
      icon: MessageSquareWarning,
      to: paths.feedback.getHref({ box: 'reported' }),
      crumbs: ['nav:feedback', 'feedback:tabs.reported'],
    },
    invitation: {
      icon: CalendarCheck,
      to: paths.calendar.getHref({ view: 'agenda' }),
      crumbs: ['nav:calendar'],
    },
  };

export type Filter = 'all' | InboxKind;

export type Selectable = Extract<InboxItem, { kind: 'leave' | 'timesheet' }>;

export const isBulk = (kind: InboxKind) => kind === 'leave' || kind === 'timesheet';

export const nameOf = (p: { firstName: string; lastName: string }) =>
  `${p.firstName} ${p.lastName}`;
