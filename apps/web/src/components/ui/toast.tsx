import { CheckCircle2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePresence } from '@/hooks/use-presence';
import { Button } from './button';

const TOAST_MS = 6000;

/**
 * A confirmation at the bottom of the screen, in the look of the dashboard's undo toast (inverse colours, countdown
 * line). Rendered in the body: an animated ancestor (tab panel) would pin it to itself, not the screen. `message` null hides it; `stamp` changes with every message so the countdown restarts.
 */
export function BottomToast({
  message,
  stamp,
  dismissLabel,
  icon = <CheckCircle2 className="size-5" />,
  action,
  onDismiss,
}: {
  message: string | null;
  stamp: number;
  dismissLabel: string;
  icon?: ReactNode;
  /** One thing to do about it, such as Undo. */
  action?: { label: string; onClick: () => void };
  onDismiss: () => void;
}) {
  const presence = usePresence(message !== null);
  // What it says stays while it leaves.
  const [shown, setShown] = useState({ message, action: action?.label });
  if (message !== null && (message !== shown.message || action?.label !== shown.action)) {
    setShown({ message, action: action?.label });
  }

  useEffect(() => {
    if (message === null) return;
    const timer = setTimeout(onDismiss, TOAST_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new stamp restarts the countdown
  }, [message, stamp]);

  if (!presence.mounted) return null;
  return createPortal(
    <div
      role="status"
      data-state={presence.state}
      className="motion-toast fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-2xl bg-foreground p-3 text-background shadow-2xl md:bottom-8"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-background/15"
      >
        {icon}
      </span>
      <p className="min-w-0 flex-1 break-words text-sm font-semibold">{shown.message}</p>
      {shown.action && (
        <Button className="shrink-0" onClick={action?.onClick}>
          {shown.action}
        </Button>
      )}
      <button
        type="button"
        aria-label={dismissLabel}
        onClick={onDismiss}
        className="flex size-11 shrink-0 items-center justify-center rounded-md text-background/80 hover:bg-background/10"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <span
        key={stamp}
        aria-hidden="true"
        className="toast-countdown absolute inset-x-0 bottom-0 h-1 origin-left bg-primary"
        style={{ animationDuration: `${TOAST_MS}ms` }}
      />
    </div>,
    document.body,
  );
}
