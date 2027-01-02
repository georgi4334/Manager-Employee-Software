import type { RequestKindKey, RequestStatus } from '@intime/contracts';
import {
  CheckCheck,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  Monitor,
  PackageOpen,
  Undo2,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

/** The picture of a kind by its key (`own` = one the workspace added); decoration, the name is always written. */
export const KIND_ICON: Record<RequestKindKey | 'own', LucideIcon> = {
  equipment: Monitor,
  access: KeyRound,
  certificate: FileText,
  own: PackageOpen,
};

export const STATUS_STYLE: Record<RequestStatus, { icon: LucideIcon; pill: string }> = {
  waiting: { icon: Clock, pill: 'border-warning text-warning' },
  approved: { icon: CheckCircle2, pill: 'border-success text-success' },
  done: { icon: CheckCheck, pill: 'border-success text-success' },
  declined: { icon: XCircle, pill: 'border-danger text-danger' },
  withdrawn: { icon: Undo2, pill: 'border-border text-muted-foreground' },
};
