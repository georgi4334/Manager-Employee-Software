import { CalendarSync } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ConnectDialog } from '@/features/calendar/components/connect-dialog';
import { usePresence } from '@/hooks/use-presence';

/** The button "Connect" and its dialog. `?connect=1` opens it, so the notification and the search lead there too. */
export function ConnectCalendar() {
  const { t } = useTranslation('calendar');
  const [params, setParams] = useSearchParams();
  const open = params.get('connect') === '1';
  // Once it is closed the dialog is taken out as a whole: with it goes an address it has just shown.
  const { mounted } = usePresence(open);
  const show = (next: boolean) =>
    setParams(
      (current) => {
        const changed = new URLSearchParams(current);
        if (next) changed.set('connect', '1');
        else changed.delete('connect');
        return changed;
      },
      { replace: true },
    );

  return (
    <>
      <Button
        variant="secondary"
        className="max-sm:w-11 max-sm:px-0"
        aria-haspopup="dialog"
        aria-label={t('connect.open')}
        title={t('connect.open')}
        onClick={() => show(true)}
      >
        <CalendarSync className="size-4" aria-hidden="true" />
        <span className="max-sm:hidden">{t('connect.button')}</span>
      </Button>
      {mounted && <ConnectDialog open={open} onClose={() => show(false)} />}
    </>
  );
}
