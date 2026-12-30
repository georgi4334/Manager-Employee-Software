import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useCancelChecklist } from '../api/cancel-checklist';
import { useChecklistErrors } from '../hooks/use-checklist-errors';

/** Asks before a checklist is cancelled for good. */
export function CancelDialog({
  open,
  checklistId,
  subtitle,
  onClose,
}: {
  open: boolean;
  checklistId: string;
  subtitle: string;
  onClose: () => void;
}) {
  const { t } = useTranslation('checklists');
  const errors = useChecklistErrors();
  const cancel = useCancelChecklist(checklistId);
  const close = () => {
    cancel.reset();
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={t('detail.confirmTitle')}
      subtitle={subtitle}
      busy={cancel.isPending}
    >
      <p className="text-sm">{t('detail.confirmCancel')}</p>
      {cancel.isError && <Alert tone="danger">{errors.apiError(cancel.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={cancel.isPending} onClick={close}>
          {t('detail.keep')}
        </Button>
        <Button
          variant="danger"
          // still on screen while the dialog closes: it must not send twice
          disabled={cancel.isPending || !open}
          onClick={() => cancel.mutate(undefined, { onSuccess: onClose })}
        >
          {t('detail.yesCancel')}
        </Button>
      </div>
    </Modal>
  );
}
