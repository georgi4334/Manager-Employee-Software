import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { usePresence } from '@/hooks/use-presence';
import { KeyCap } from './key-cap';
import { PalettePanel } from './palette-panel';

const onMac = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const isShortcut = (event: globalThis.KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  // The physical key, so Ctrl+K also works on Cyrillic and other non-Latin layouts.
  (event.code === 'KeyK' || event.key.toLowerCase() === 'k');

/**
 * The header search (docs/adr/0039-command-palette.md): a button, Ctrl+K / ⌘K, and the dialog with pages, actions,
 * people, projects and tasks. Choosing an entry only navigates.
 */
export function CommandPalette() {
  const { t } = useTranslation('palette');
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!isShortcut(event)) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex min-h-11 min-w-11 items-center justify-center gap-2.5 rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:mr-2 md:w-72 md:justify-start md:border md:border-border md:bg-surface md:px-4 md:text-sm md:hover:border-brand md:hover:bg-surface md:focus-visible:border-brand lg:w-[26rem]"
      >
        <Search className="size-5 shrink-0 md:size-4" aria-hidden="true" />
        <span className="sr-only md:not-sr-only md:min-w-0 md:flex-1 md:truncate md:text-left">
          {t('trigger')}
        </span>
        <span aria-hidden="true" className="hidden shrink-0 items-center gap-1 lg:flex">
          <KeyCap>{onMac() ? '⌘' : t('keys.ctrl')}</KeyCap>
          <KeyCap>K</KeyCap>
        </span>
      </button>
      <PaletteDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function PaletteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const presence = usePresence(open);
  if (!presence.mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:p-6 md:pt-[12vh]">
      <div
        aria-hidden="true"
        data-state={presence.state}
        className="motion-fade scrim absolute inset-0"
        onClick={onClose}
      />
      {open && <PalettePanel state={presence.state} onClose={onClose} />}
    </div>,
    document.body,
  );
}
