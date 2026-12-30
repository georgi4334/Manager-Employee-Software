import { MessagesSquare } from 'lucide-react';
import { paths } from '@/config/paths';
import { Rows, Row, Muted } from '@/features/dashboard/components/ui';
import { useMeetings } from '@/features/one-on-ones/api/get-meetings';
import { formatDay } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function OneOnOnesCard() {
  const { t, language } = useLang();
  const query = useMeetings({ status: 'upcoming', page: 1 });
  return (
    <Card id="one_on_ones" icon={MessagesSquare} to={paths.oneOnOnes.list.getHref()}>
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.slice(0, 4).map((m) => (
              <Row
                key={m.id}
                title={`${m.other.firstName} ${m.other.lastName}`}
                detail={formatDay(m.date, language, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
                aside={m.time}
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.one_on_ones.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
