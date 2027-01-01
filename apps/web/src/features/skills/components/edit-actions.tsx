import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** The buttons under an edit form. Delete is there only when it is possible; it asks in a dialog of its own. */
export function EditActions({
  pending,
  done,
  onCancel,
  onDelete,
}: {
  pending: boolean;
  /** Saved, the dialog is closing: it must not send twice. */
  done: boolean;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation('skills');
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {onDelete && (
        <Button
          variant="ghost"
          className="mr-auto text-danger"
          aria-haspopup="dialog"
          disabled={pending}
          onClick={onDelete}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {t('catalog.delete')}
        </Button>
      )}
      <Button variant="secondary" disabled={pending} onClick={onCancel}>
        {t('catalog.cancel')}
      </Button>
      <Button type="submit" disabled={pending || done}>
        {t('catalog.save')}
      </Button>
    </div>
  );
}
