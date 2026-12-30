import { Trash2, Undo2, X } from 'lucide-react';
import { useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { usePresence } from '@/hooks/use-presence';

const UNDO_MS = 8000;

/**
 * "In today · Removed … Undo": only the last removal, for a few seconds (nothing is saved until Save). Inverse colours,
 * a filled Undo and a countdown line, so it is seen at once.
 */
export function UndoToast({
  name,
  stamp,
  onUndo,
  onDismiss,
}: {
  /** The removed widget's name; null hides the toast. */
  name: string | null;
  /** Changes with every removal, so the countdown restarts. */
  stamp: number;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation('dashboard');
  const presence = usePresence(name !== null);
  const undo = useRef<HTMLButtonElement>(null);
  const [shown, setShown] = useState(name);
  if (name !== null && name !== shown) setShown(name);

  useEffect(() => {
    if (name === null) return;
    // the remove button is gone: focus goes to Undo so it is one key away
    undo.current?.focus();
    const timer = setTimeout(onDismiss, UNDO_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, stamp]);

  if (!presence.mounted) return null;
  return (
    <div
      role="status"
      data-state={presence.state}
      className="motion-toast fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-2xl bg-foreground p-3 text-background shadow-2xl md:bottom-8"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-background/15"
      >
        <Trash2 className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{shown}</p>
        <p className="text-xs text-background/80">{t('removedNote')}</p>
      </div>
      <Button ref={undo} onClick={onUndo} className="shrink-0">
        <Undo2 className="size-4" aria-hidden="true" />
        {t('undo')}
      </Button>
      <button
        type="button"
        aria-label={t('dismiss')}
        onClick={onDismiss}
        className="flex size-11 shrink-0 items-center justify-center rounded-md text-background/80 hover:bg-background/10"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <span
        key={stamp}
        aria-hidden="true"
        className="toast-countdown absolute inset-x-0 bottom-0 h-1 origin-left bg-primary"
        style={{ animationDuration: `${UNDO_MS}ms` }}
      />
    </div>
  );
}
