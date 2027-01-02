import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** Edit and delete of a task; both open a dialog that the page owns. */
export function TaskActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const { t } = useTranslation('tasks');
  return (
    <span className="relative z-10 flex gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('card.edit')}
        title={t('card.edit')}
        aria-haspopup="dialog"
        onClick={onEdit}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('card.delete')}
        title={t('card.delete')}
        aria-haspopup="dialog"
        onClick={onDelete}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    </span>
  );
}
