import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router';
import { usePopup } from './use-popup';

/**
 * A small panel that hangs off a button of the header. It is not modal: besides a tap outside and the focus leaving it,
 * Escape (wherever the focus is) and any navigation close it.
 */
export function useHeaderPanel() {
  const { open, setOpen, presence, root, trigger, onBlur } = usePopup();
  const panelId = useId();
  const { pathname } = useLocation();
  const [path, setPath] = useState(pathname);
  if (path !== pathname) {
    setPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen, trigger]);

  return {
    presence,
    root,
    trigger,
    onBlur,
    panelId,
    /** What the button says about the panel. */
    expanded: {
      'aria-expanded': open,
      'aria-controls': open ? panelId : undefined,
    },
    toggle: () => setOpen((value) => !value),
    close: () => setOpen(false),
  };
}
