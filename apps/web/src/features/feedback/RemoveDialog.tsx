import { useTranslation } from 'react-i18next';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Modal } from '@/shared/ui/modal';
import { useRemoveFeedback } from './hooks';
import { useFeedbackErrors } from './use-feedback-errors';

/** Asks before feedback is removed for good. */
export function RemoveDialog({
  id,
  onClose,
  onRemoved,
}: {
  /** The feedback in question; null = closed. */
  id: string | null;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const { t } = useTranslation('feedback');
  const errors = useFeedbackErrors();
  const remove = useRemoveFeedback();
  const close = () => {
    remove.reset();
    onClose();
  };
  return (
    <Modal open={id !== null} onClose={close} title={t('remove.title')} busy={remove.isPending}>
      <p className="text-sm">{t('remove.text')}</p>
      {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={remove.isPending} onClick={close}>
          {t('card.cancel')}
        </Button>
        <Button
          variant="danger"
          // still on screen while the dialog closes: it must not send twice
          disabled={remove.isPending || id === null}
          onClick={() => {
            if (id) remove.mutate(id, { onSuccess: onRemoved });
          }}
        >
          {t('card.confirmRemove')}
        </Button>
      </div>
    </Modal>
  );
}
