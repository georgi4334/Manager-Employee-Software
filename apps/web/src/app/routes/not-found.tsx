import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { MessagePage } from '@/components/errors/message-page';
import { Button } from '@/components/ui/button';
import { paths } from '@/config/paths';

export default function NotFoundPage() {
  const { t } = useTranslation(['common', 'errors']);
  return (
    <MessagePage title={t('errors:notFoundTitle')} text={t('errors:notFoundText')}>
      <Button asChild>
        <Link to={paths.dashboard.getHref()}>{t('common:backToDashboard')}</Link>
      </Button>
    </MessagePage>
  );
}
