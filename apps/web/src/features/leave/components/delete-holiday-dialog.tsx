import type { Holiday } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { formatDay } from '@/utils/format';
import { useDeleteHoliday } from '../api/delete-holiday';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { useHolidayName } from '../utils/names';

/** Asks before a day off of the company is deleted. */
export function DeleteHolidayDialog({
  open,
  holiday,
  onClose,
  onDeleted,
}: {
  open: boolean;
  holiday: Holiday | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t, i18n } = useTranslation('leave');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useLeaveErrors();
  const holidayName = useHolidayName();
  const remove = useDeleteHoliday();
  const close = () => {
    remove.reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      busy={remove.isPending}
      title={holiday && t('settings.holidays.deleteTitle', { name: holidayName(holiday) })}
      subtitle={holiday && formatDay(holiday.date, language, { dateStyle: 'full' })}
    >
      <p className="text-sm">{t('settings.holidays.deleteText')}</p>
      {remove.isError && <Alert tone="danger">{errors.apiError(remove.error)}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={remove.isPending} onClick={close}>
          {t('settings.types.cancel')}
        </Button>
        <Button
          variant="danger"
          disabled={remove.isPending || !open}
          onClick={() => {
            if (holiday?.id) remove.mutate(holiday.id, { onSuccess: onDeleted });
          }}
        >
          {remove.isPending ? t('settings.holidays.deleting') : t('settings.holidays.delete')}
        </Button>
      </div>
    </Modal>
  );
}
