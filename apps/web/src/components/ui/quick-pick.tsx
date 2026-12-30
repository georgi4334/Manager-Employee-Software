import type { ButtonHTMLAttributes } from 'react';

/** One tap fills a field with a usual value; `picked` marks the value the field has now. */
export function QuickPick({
  picked,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'className'> & { picked: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      className="min-h-11 rounded-full border border-border px-3 text-sm font-medium tabular-nums hover:bg-accent disabled:opacity-60 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
      {...props}
    />
  );
}
