import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { Button } from '@/components/ui/button';
import { LateBadge } from '@/components/ui/late-badge';
import { initials } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { nameOf } from './kinds';
import { Shell } from './row';

export function ReviewRow({ item }: { item: Extract<InboxItem, { kind: 'review' }> }) {
  const { t } = useTranslation('inbox');
  const { review, part, late } = item;
  const name = nameOf(review.employee);
  return (
    <Shell
      who={initials(review.employee.firstName, review.employee.lastName)}
      title={part === 'self' ? t('review.self') : t('review.manager', { name })}
      meta={review.cycle.name}
      age={late ? <LateBadge /> : null}
      actions={
        <Button asChild>
          <Link
            to={paths.reviews.detail.getHref(review.id)}
            aria-label={part === 'self' ? t('review.writeSelf') : t('review.writeFor', { name })}
          >
            {t('review.write')}
          </Link>
        </Button>
      }
    />
  );
}
