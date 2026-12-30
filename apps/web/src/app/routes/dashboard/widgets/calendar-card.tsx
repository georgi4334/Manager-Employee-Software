import { addDays } from '@intime/contracts';
import { CalendarDays } from 'lucide-react';
import { paths } from '@/config/paths';
import { useEvents } from '@/features/calendar/api/get-events';
import { Rows, Row, Muted } from '@/features/dashboard/components/ui';
import { useToday } from '@/hooks/use-today';
import { formatDay } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function CalendarCard() {
  const { t, language } = useLang();
  const today = useToday();
  const query = useEvents(today, addDays(today, 13));
  const items = (query.data?.items ?? []).slice(0, 5);
  return (
    <Card id="calendar" icon={CalendarDays} to={paths.calendar.getHref()}>
      <State query={query}>
        {items.length ? (
          <Rows>
            {items.map((e) => (
              <Row
                key={`${e.id}:${e.occurrenceDate}`}
                title={e.title}
                detail={formatDay(e.occurrenceDate ?? e.startDate, language, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
                aside={e.allDay ? t('widgets.calendar.allDay') : e.startTime}
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.calendar.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
