import { X } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { usePresence } from '@/shared/lib/motion';
import { Button } from '@/shared/ui/button';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const DialogBusyContext = createContext<((change: 1 | -1) => void) | null>(null);

/**
 * For content of a dialog that sends something: while `busy`, the dialog cannot be closed. Closing would not
 * stop the request, and its answer would reach nobody.
 */
export function useDialogBusy(busy: boolean) {
  const report = useContext(DialogBusyContext);
  useEffect(() => {
    if (!busy || !report) return;
    report(1);
    return () => report(-1);
  }, [busy, report]);
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** The heading of the dialog; it names it for assistive technology. */
  title: ReactNode;
  /** Small text under the title. */
  subtitle?: ReactNode;
  /** Something is being sent: the dialog stays open until the answer is there. Content uses `useDialogBusy`. */
  busy?: boolean;
  children: ReactNode;
}

/**
 * A dialog over the page: a centred card (a bottom sheet on phones) with a backdrop. Escape, a click
 * on the backdrop and the close button close it, but not while it is sending; Tab stays inside; the focus
 * returns to what opened it.
 */
export function Modal({ open, onClose, title, subtitle, busy = false, children }: ModalProps) {
  const { t } = useTranslation('common');
  const presence = usePresence(open);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [sending, setSending] = useState(0);
  const locked = busy || sending > 0;
  const [reportBusy] = useState(() => (change: 1 | -1) => setSending((count) => count + change));
  const close = () => {
    if (!locked) onClose();
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // A form can name the field to start in.
    (panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current)?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Only this dialog closes; a menu or picker inside handles its own Escape first.
      if (event.defaultPrevented) return;
      closeRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = scroll;
      opener?.focus?.();
    };
  }, [open]);

  // Sending switches buttons off, and a button that is off loses the focus to the page behind. The dialog holds it
  // meanwhile and gives it back when it stays open.
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open || !panel.current) {
      lastFocus.current = null;
      return;
    }
    const focused = document.activeElement;
    if (!locked) {
      if (focused === panel.current) lastFocus.current?.focus();
    } else if (!panel.current.contains(focused) || focused?.matches(':disabled')) {
      panel.current.focus();
    }
  }, [open, locked]);

  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    if (
      event.shiftKey &&
      (document.activeElement === first || document.activeElement === panel.current)
    ) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!presence.mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <div
        aria-hidden="true"
        data-state={presence.state}
        className="motion-fade scrim absolute inset-0"
        // A click here must not take the focus out of a dialog that stays open.
        onMouseDown={(event) => event.preventDefault()}
        onClick={close}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-state={presence.state}
        onKeyDown={trapTab}
        onFocus={(event) => {
          if (event.target !== panel.current) lastFocus.current = event.target;
        }}
        className="motion-pop menu-panel relative flex max-h-[90dvh] w-full max-w-xl flex-col rounded-b-none p-0 outline-none md:rounded-b-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border p-4">
          <div className="min-w-0">
            <h2 id={titleId} className="break-words text-lg font-semibold leading-snug">
              {title}
            </h2>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('close')}
            disabled={locked}
            onClick={close}
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <DialogBusyContext.Provider value={reportBusy}>{children}</DialogBusyContext.Provider>
        </div>
      </div>
    </div>,
    document.body,
  );
}
