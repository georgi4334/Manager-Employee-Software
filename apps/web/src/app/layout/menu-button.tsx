import type { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/cn';

export function MenuButton({
  icon: Icon,
  label,
  disabled = false,
  onClick,
  className,
  ...aria
}: {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onClick: () => void;
  'aria-expanded'?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-disabled={disabled || undefined}
      onClick={() => !disabled && onClick()}
      {...aria}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-sidebar-muted transition-colors',
        disabled
          ? 'cursor-not-allowed opacity-40'
          : 'hover:bg-sidebar-border/60 hover:text-sidebar-foreground',
        className,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
