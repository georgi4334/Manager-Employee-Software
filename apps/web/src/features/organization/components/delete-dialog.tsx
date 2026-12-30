import type { UseMutationResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useOrgErrors } from '../hooks/use-org-errors';

/** Asks before a department or a team is deleted for good. */
export function DeleteDialog({
  open,
  name,
  remove,
  onClose,
  onDeleted,
}: {
  open: boolean;
  name: string;
  remove: UseMutationResult<unknown, Error, void>;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation('organization');
  const errors = useOrgErrors();
  const close = () => {
    remove.reset();
    onClose();
  };
  return (
    <Modal open={open} onClose={close} title={t('deleteTitle', { name })} busy={remove.isPending}>
      <p className="text-sm">{t('deleteText')}</p>
      {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={remove.isPending} onClick={close}>
          {t('actions.cancel')}
        </Button>
        <Button
          variant="danger"
          // still on screen while the dialog closes: it must not send twice
          disabled={remove.isPending || !open}
          onClick={() => remove.mutate(undefined, { onSuccess: onDeleted })}
        >
          {t('actions.confirmDelete')}
        </Button>
      </div>
    </Modal>
  );
}
