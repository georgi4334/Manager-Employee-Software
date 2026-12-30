import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { paths } from '@/config/paths';
import { MessagePage } from './message-page';

export function ForbiddenPage() {
  const { t } = useTranslation(['common', 'errors']);
  return (
    <MessagePage title={t('errors:forbiddenTitle')} text={t('errors:forbiddenText')}>
      <Button asChild>
        <Link to={paths.dashboard.getHref()}>{t('common:backToDashboard')}</Link>
      </Button>
    </MessagePage>
  );
}
