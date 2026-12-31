import { useTranslation } from 'react-i18next';
import { KeyCap } from './key-cap';

/** What the keys do, and how many results there are (`md` and up; decoration). */
export function PaletteHints({ status }: { status: string }) {
  const { t } = useTranslation('palette');
  return (
    <div className="hidden items-center gap-4 border-t border-border px-4 py-2 text-xs text-muted-foreground md:flex">
      <span aria-hidden="true" className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1.5">
          <KeyCap>↑</KeyCap>
          <KeyCap>↓</KeyCap>
          {t('hints.move')}
        </span>
        <span className="flex items-center gap-1.5">
          <KeyCap>↵</KeyCap>
          {t('hints.open')}
        </span>
        <span className="flex items-center gap-1.5">
          <KeyCap>Tab</KeyCap>
          {t('hints.scope')}
        </span>
        <span className="flex items-center gap-1.5">
          <KeyCap>Esc</KeyCap>
          {t('hints.close')}
        </span>
      </span>
      <span className="ml-auto shrink-0 tabular-nums" aria-hidden="true">
        {status}
      </span>
    </div>
  );
}
