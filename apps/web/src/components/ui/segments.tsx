import type { InputHTMLAttributes, ReactNode, Ref } from 'react';

/** A choice of a few in one row, all in sight: radio buttons drawn as one bar. */
export function Segments({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex divide-x divide-border overflow-hidden rounded-md border border-border">
        {children}
      </div>
    </fieldset>
  );
}

interface SegmentProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> {
  ref?: Ref<HTMLInputElement>;
}

export function Segment({ children, ...input }: SegmentProps) {
  return (
    <label className="relative flex min-h-11 flex-auto cursor-pointer items-center justify-center gap-2 px-2 text-center text-sm font-medium transition-colors has-[:checked]:bg-accent has-[:checked]:text-accent-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring">
      <input type="radio" className="sr-only" {...input} />
      {children}
    </label>
  );
}
