import type { TaskStatus } from '@intime/contracts';
import { CircleCheck, CircleDashed, Eye, Timer, type LucideIcon } from 'lucide-react';

/** One icon and colour per stage; the stage is always also written (column, select or text). */
export const STAGE: Record<TaskStatus, { icon: LucideIcon; text: string; bar: string }> = {
  todo: { icon: CircleDashed, text: 'text-muted-foreground', bar: 'bg-muted-foreground' },
  in_progress: { icon: Timer, text: 'text-info', bar: 'bg-info' },
  review: { icon: Eye, text: 'text-warning', bar: 'bg-warning' },
  done: { icon: CircleCheck, text: 'text-success', bar: 'bg-success' },
};
