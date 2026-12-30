import { useState } from 'react';

/**
 * A dialog about one item (none = a new one). The item stays while the dialog closes; the stamp gives every opening
 * a fresh form.
 */
export function useItemDialog<T>() {
  const [state, setState] = useState<{ open: boolean; item?: T; stamp: number }>({
    open: false,
    stamp: 0,
  });
  return {
    ...state,
    show: (item?: T) => setState((current) => ({ open: true, item, stamp: current.stamp + 1 })),
    close: () => setState((current) => ({ ...current, open: false })),
  };
}
