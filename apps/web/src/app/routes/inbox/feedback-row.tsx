import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Button } from '@/components/ui/button';
import { paths } from '@/config/paths';
import { formatDay } from '@/utils/format';
import { Shell, Age } from './row';

export function FeedbackRow({ item }: { item: Extract<InboxItem, { kind: 'feedback' }> }) {
  const { t, i18n } = useTranslation('inbox');
  const language = i18n.resolvedLanguage ?? 'en';
  return (
    <Shell
      who="!"
      title={t('feedback.title')}
      meta={t('feedback.meta', { date: formatDay(item.item.createdAt.slice(0, 10), language) })}
      age={<Age since={item.item.createdAt} />}
      actions={
        <Button asChild variant="secondary">
          <Link to={paths.feedback.getHref({ box: 'reported' })}>{t('feedback.open')}</Link>
        </Button>
      }
    />
  );
}
