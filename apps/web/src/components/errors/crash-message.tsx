import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { reloadPage } from '@/lib/reload';
import { MessagePage } from './message-page';

/** Something broke, or a page's script did not arrive. Says so in words; the error itself is only in the console. */
export function CrashMessage({ kind = 'crash' }: { kind?: 'crash' | 'pageLoad' }) {
  const { t } = useTranslation('errors');
  return (
    <div role="alert">
      <MessagePage title={t(`${kind}Title`)} text={t(`${kind}Text`)}>
        <Button onClick={reloadPage}>{t('reload')}</Button>
      </MessagePage>
    </div>
  );
}
