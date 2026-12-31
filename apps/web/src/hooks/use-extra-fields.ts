import { useEffect, useState, type RefObject } from 'react';

/**
 * Optional fields of a form: each opens with its button and then takes the focus. `used` are the ones that are open
 * from the start.
 */
export function useExtraFields<T extends string>(
  form: RefObject<HTMLElement | null>,
  used: () => readonly T[],
) {
  const [open, setOpen] = useState<ReadonlySet<T>>(() => new Set(used()));
  // The field that was just asked for takes the focus.
  const [asked, setAsked] = useState<T | null>(null);
  useEffect(() => {
    // Clear of the docked buttons, which would cover the lower half of a tall field.
    const field = asked && form.current?.querySelector(':focus');
    if (field) field.scrollIntoView?.({ block: 'center' });
  }, [asked, form]);
  return {
    open,
    asked,
    ask: (field: T) => {
      setOpen(new Set([...open, field]));
      setAsked(field);
    },
    /** A field that comes back on its own must not take the focus again. */
    forget: () => setAsked(null),
  };
}

export type ExtraFields<T extends string> = ReturnType<typeof useExtraFields<T>>;
