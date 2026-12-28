import type { FeedbackKind, FeedbackVisibility } from '@intime/contracts';
import { Lightbulb, Lock, ThumbsUp, Users, type LucideIcon } from 'lucide-react';

/** Praise is green with a thumb, constructive feedback blue with a bulb: the same in the form and on the cards. */
export const KIND_STYLE: Record<
  FeedbackKind,
  { icon: LucideIcon; tile: string; pill: string; text: string }
> = {
  praise: {
    icon: ThumbsUp,
    tile: 'bg-success text-success-foreground',
    pill: 'border-success text-success',
    text: 'text-success',
  },
  constructive: {
    icon: Lightbulb,
    tile: 'bg-info text-info-foreground',
    pill: 'border-info text-info',
    text: 'text-info',
  },
};

export const VISIBILITY_ICON: Record<FeedbackVisibility, LucideIcon> = {
  recipient: Lock,
  recipient_and_manager: Users,
};
