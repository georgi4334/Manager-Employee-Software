import { useState, type MouseEvent, type FocusEvent } from 'react';
import { createPortal } from 'react-dom';

/**
 * The label of a rail entry beside it, on hover and keyboard focus (and gone with Escape). Fixed and portalled because
 * the scrolling menu would clip it; decoration only, the link keeps its own name.
 */
export function useRailTip() {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const show = (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAt({ top: box.top + box.height / 2, left: box.right + 10 });
  };
  const hide = () => setAt(null);
  return {
    handlers: {
      onMouseEnter: show,
      onMouseLeave: hide,
      onFocus: show,
      onBlur: hide,
      onClick: hide,
      onKeyDown: (event: { key: string }) => event.key === 'Escape' && hide(),
    },
    render: (label: string) =>
      at &&
      createPortal(
        <span
          aria-hidden="true"
          data-rail-tip=""
          style={{ top: at.top, left: at.left }}
          className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-sidebar-border bg-sidebar px-2.5 py-1.5 text-xs font-medium text-sidebar-foreground shadow-card"
        >
          {label}
        </span>,
        document.body,
      ),
  };
}
