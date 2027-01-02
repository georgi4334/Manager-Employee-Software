import type { CalendarLink } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useDialogBusy } from '@/components/ui/modal';
import { useDeleteCalendarLink } from '../api/delete-calendar-link';
import { useCalendarErrors } from '../hooks/use-calendar-errors';

/** Asks before an address ends, because a new one has to be entered over there again. */
export function EndLink({ link, onDone }: { link: CalendarLink; onDone: () => void }) {
  const { t } = useTranslation('calendar');
  const errors = useCalendarErrors();
  const end = useDeleteCalendarLink(link.id);
  useDialogBusy(end.isPending);
  return (
    <div className="space-y-4">
      <p className="text-sm">{t('connect.end.text')}</p>
      {end.isError && <Alert tone="danger">{errors.apiError(end.error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={end.isPending} onClick={onDone}>
          {t('connect.end.keep')}
        </Button>
        <Button
          variant="danger"
          disabled={end.isPending}
          onClick={() => end.mutate(undefined, { onSuccess: onDone })}
        >
          {t('connect.end.confirm')}
        </Button>
      </div>
    </div>
  );
}
