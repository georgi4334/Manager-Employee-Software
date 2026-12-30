import { ClipboardCheck } from 'lucide-react';
import { paths } from '@/config/paths';
import { Rows, Row, Pill, Muted } from '@/features/dashboard/components/ui';
import { useReviews } from '@/features/reviews/api/get-reviews';
import { useLang, Card, State } from './widget-parts';

export function ReviewsCard() {
  const { t } = useLang();
  const query = useReviews({ box: 'mine', cycleId: '', page: 1 });
  return (
    <Card id="reviews" icon={ClipboardCheck} to={paths.reviews.list.getHref()}>
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.slice(0, 3).map((r) => (
              <Row
                key={r.id}
                title={r.cycle.name}
                aside={
                  <Pill tone={r.released ? 'accent' : 'muted'}>
                    {t(
                      r.released
                        ? 'widgets.reviews.released'
                        : r.selfSubmitted
                          ? 'widgets.reviews.submitted'
                          : 'widgets.reviews.todo',
                    )}
                  </Pill>
                }
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.reviews.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
