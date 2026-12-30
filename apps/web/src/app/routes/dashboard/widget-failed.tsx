import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** In place of a widget that broke, so the rest of the dashboard keeps working. */
export function WidgetFailed({ name, onRetry }: { name: string; onRetry: () => void }) {
  const { t } = useTranslation(['dashboard', 'common']);
  return (
    <section role="alert" className="flex min-h-36 flex-col gap-2 rounded-xl glass p-4">
      <h2 className="text-base font-semibold">{name}</h2>
      <p className="text-sm text-muted-foreground">{t('widgetFailed')}</p>
      <Button variant="secondary" className="mt-auto self-start" onClick={onRetry}>
        {t('common:retry')}
      </Button>
    </section>
  );
}
