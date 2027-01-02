import { useEffect, useRef, type ReactNode } from 'react';

/** One step of a dialog with several. With `focus` it takes the focus when it appears, so a keyboard goes on from there. */
export function DialogStep({
  label,
  focus,
  children,
}: {
  label: string;
  focus: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return (
    <div ref={ref} role="group" aria-label={label} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
}
