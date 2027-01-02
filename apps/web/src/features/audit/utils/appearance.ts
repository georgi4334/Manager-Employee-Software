import type { AuditArea } from '@intime/contracts';
import {
  type LucideIcon,
  Building2,
  UserCog,
  ShieldCheck,
  Users,
  Wallet,
  Lock,
  CalendarOff,
  Clock,
  Timer,
  Briefcase,
  CalendarDays,
  Target,
  Award,
  MessageSquareText,
  GraduationCap,
  ListChecks,
  PackageOpen,
} from 'lucide-react';

export const AREA_ICON: Record<AuditArea, LucideIcon> = {
  workspace: Building2,
  users: UserCog,
  roles: ShieldCheck,
  people: Users,
  compensation: Wallet,
  privacy: Lock,
  leave: CalendarOff,
  attendance: Clock,
  time: Timer,
  projects: Briefcase,
  calendar: CalendarDays,
  goals: Target,
  reviews: Award,
  feedback: MessageSquareText,
  skills: GraduationCap,
  checklists: ListChecks,
  requests: PackageOpen,
};

type Tone = 'added' | 'removed' | 'changed';

/** What kind of change, from the verb of the action (decoration: the action is always written in words). */
export function actionTone(action: string): Tone {
  const verb = action.split('.')[1] ?? '';
  // Whole words of the verb only: "reset" is not "set", "reopened" is not "opened".
  if (
    /(^|_)(created|added|invited|started|enabled|reactivated|granted|requested|set|opened)$/.test(
      verb,
    )
  )
    return 'added';
  if (
    /(^|_)(deleted|removed|erased|disabled|deactivated|cancelled|rejected|offboarded)$/.test(verb)
  )
    return 'removed';
  return 'changed';
}

export const TONE_DOT: Record<Tone, string> = {
  added: 'bg-success',
  removed: 'bg-danger',
  changed: 'bg-brand',
};
