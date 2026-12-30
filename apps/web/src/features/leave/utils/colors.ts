import type { LeaveColor } from '@intime/contracts';

/** A leave type's colour as a fill, and a mark that is readable on it. */
export const COLOR_DOT: Record<LeaveColor, string> = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  accent: 'bg-accent-foreground',
};

export const COLOR_MARK: Record<LeaveColor, string> = {
  primary: 'text-primary-foreground',
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
  danger: 'text-danger-foreground',
  info: 'text-info-foreground',
  accent: 'text-accent',
};
