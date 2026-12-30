import { weekStartOf, addDays } from '@intime/contracts';
import { Gauge } from 'lucide-react';
import { paths } from '@/config/paths';
import { useCapacity } from '@/features/capacity/api/get-capacity';
import { Meter, Muted } from '@/features/dashboard/components/ui';
import { useToday } from '@/hooks/use-today';
import { useLang, Card, State } from './widget-parts';
import { loadPercent } from './workload-stat';

export function CapacityCard() {
  const { t } = useLang();
  const today = useToday();
  const from = weekStartOf(today);
  const query = useCapacity({ from, to: addDays(from, 6), projectId: '', q: '', page: 1 });
  const people = (query.data?.items ?? []).slice(0, 6);
  return (
    <Card id="capacity" icon={Gauge} to={paths.capacity.getHref()}>
      <State query={query}>
        {people.length ? (
          <ul>
            {people.map((p) => {
              const percent = loadPercent(p.plannedMinutes, p.availableMinutes);
              return (
                <Meter
                  key={p.employee.id}
                  label={`${p.employee.firstName} ${p.employee.lastName}`}
                  percent={percent}
                  text={t('widgets.capacity.planned', { percent })}
                />
              );
            })}
          </ul>
        ) : (
          <Muted>{t('widgets.capacity.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
