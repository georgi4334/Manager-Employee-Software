import { useId, type InputHTMLAttributes, type Ref } from 'react';

interface SwitchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'> {
  label: string;
  /** What the setting does, in one line. */
  hint?: string;
  ref?: Ref<HTMLInputElement>;
}

/** An on/off setting for forms: a native checkbox (works with `register`) drawn as a switch, the whole row clickable. */
export function SwitchField({ label, hint, ...props }: SwitchFieldProps) {
  const id = useId();
  return (
    <label className="relative flex min-h-11 cursor-pointer items-center gap-4 py-2">
      <span className="min-w-0 flex-1">
        <span id={`${id}-label`} className="block text-sm font-medium">
          {label}
        </span>
        {hint && (
          <span id={`${id}-hint`} className="block text-xs text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
      <input
        {...props}
        type="checkbox"
        role="switch"
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full border border-muted-foreground/60 bg-surface-muted transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-muted-foreground after:shadow-card after:transition-transform peer-checked:border-primary peer-checked:bg-primary peer-checked:after:translate-x-5 peer-checked:after:bg-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-60"
      />
    </label>
  );
}
