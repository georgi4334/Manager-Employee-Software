import type { OneOnOneDetail, OneOnOneMode } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal, useDialogBusy } from '@/components/ui/modal';
import { formatDay } from '@/utils/format';
import { useUpdateMeeting } from '../api/update-meeting';
import { useMeetingErrors } from '../hooks/use-meeting-errors';
import { SeriesChoice } from './series-choice';

interface CancelProps {
  meeting: OneOnOneDetail;
  onClose: () => void;
}

/** Asks before a 1:1 is cancelled for good; for a repeating one it can end the series. */
export function CancelDialog({ open, ...props }: CancelProps & { open: boolean }) {
  const { t, i18n } = useTranslation('meetings');
  const language = i18n.resolvedLanguage ?? 'en';
  const { other, date, time } = props.meeting;
  const person = t('card.with', { name: `${other.firstName} ${other.lastName}` });
  return (
    <Modal
      open={open}
      onClose={props.onClose}
      title={t('cancel.title')}
      subtitle={`${person} · ${formatDay(date, language)}, ${time}`}
    >
      <CancelQuestion {...props} />
    </Modal>
  );
}

function CancelQuestion({ meeting, onClose }: CancelProps) {
  const { t } = useTranslation('meetings');
  const errors = useMeetingErrors();
  const update = useUpdateMeeting(meeting.id);
  useDialogBusy(update.isPending);
  const [mode, setMode] = useState<OneOnOneMode>('this');
  const repeats = meeting.repeatWeeks !== null && meeting.status === 'scheduled';
  return (
    <>
      {repeats && <SeriesChoice value={mode} onChange={setMode} hint={t('series.cancelHint')} />}
      <p className="text-sm">{t('cancel.text')}</p>
      {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={update.isPending} onClick={onClose}>
          {t('cancel.keep')}
        </Button>
        <Button
          variant="danger"
          // still on screen while the dialog closes: it must not send twice
          disabled={update.isPending || update.isSuccess}
          onClick={() =>
            update.mutate(
              { body: { status: 'cancelled' }, mode: repeats ? mode : 'this' },
              { onSuccess: onClose },
            )
          }
        >
          {t('confirmCancel')}
        </Button>
      </div>
    </>
  );
}
