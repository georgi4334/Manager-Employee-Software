import { CheckCircle2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePresence } from '@/hooks/use-presence';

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
  onDismiss,
}: {
  message: string | null;
  stamp: number;
  dismissLabel: string;
  icon?: ReactNode;
  onDismiss: () => void;
}) {
  const presence = usePresence(message !== null);
  const [shown, setShown] = useState(message);
  if (message !== null && message !== shown) setShown(message);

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
      <p className="min-w-0 flex-1 text-sm font-semibold">{shown}</p>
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
