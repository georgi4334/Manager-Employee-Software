import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The last place of the grid while it is arranged: opens the list of widgets that can be added. */
export function AddTile({ available, onAdd }: { available: number; onAdd: () => void }) {
  const { t } = useTranslation('dashboard');
  return (
    <li data-add-tile>
      <button
        type="button"
        onClick={onAdd}
        className="flex h-full min-h-40 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-primary/40 p-4 text-sm font-medium text-primary transition-colors hover:border-primary hover:bg-primary/5"
      >
        <Plus className="size-6" aria-hidden="true" />
        {t('addTile')}
        <span className="text-xs font-normal text-muted-foreground">
          {t('available', { count: available })}
        </span>
      </button>
    </li>
  );
}
