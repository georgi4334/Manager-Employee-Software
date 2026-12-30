import { Target } from 'lucide-react';
import { paths } from '@/config/paths';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Meter, Muted } from '@/features/dashboard/components/ui';
import { useGoals } from '@/features/goals/api/get-goals';
import { useLang, Card, State } from './widget-parts';

/** More goals as the card gets wider: 4, then 6 in two columns, then 8 in three. */
const GOALS_BY_SPAN = { 1: 4, 2: 6, 3: 8, 4: 8 } as const;

const GOALS_GRID = {
  1: '',
  2: 'grid gap-x-6 sm:grid-cols-2',
  3: 'grid gap-x-6 sm:grid-cols-3',
  4: 'grid gap-x-6 sm:grid-cols-3',
} as const;

export function GoalsCard() {
  const { t } = useLang();
  const span = useWidgetSpan();
  const query = useGoals({
    scope: 'all',
    status: 'open',
    q: '',
    page: 1,
    pageSize: GOALS_BY_SPAN[span],
  });
  return (
    <Card id="goals" icon={Target} to={paths.goals.list.getHref()}>
      <State query={query}>
        {query.data?.items.length ? (
          <ul className={GOALS_GRID[span]}>
            {query.data.items.map((g) => (
              <Meter
                key={g.id}
                label={g.title}
                percent={g.progressPct}
                text={t('widgets.goals.progress', { percent: g.progressPct })}
              />
            ))}
          </ul>
        ) : (
          <Muted>{t('widgets.goals.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
