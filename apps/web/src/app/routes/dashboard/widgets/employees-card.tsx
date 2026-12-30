import { Users } from 'lucide-react';
import { useEmployees } from '@/api/employees/get-employees';
import { paths } from '@/config/paths';
import { formatNumber } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function EmployeesCard() {
  const { t, language } = useLang();
  const query = useEmployees({ q: '', status: 'active', page: 1 });
  const people = query.data?.items ?? [];
  return (
    <Card id="employees" icon={Users} to={paths.employees.list.getHref()}>
      <State query={query}>
        <div className="space-y-3">
          <p className="text-sm">
            {t('widgets.employees.active', {
              count: query.data?.total ?? 0,
              total: formatNumber(query.data?.total ?? 0, language),
            })}
          </p>
          <ul className="flex -space-x-2" aria-hidden="true">
            {people.slice(0, 6).map((p) => (
              <li
                key={p.id}
                className="grid size-9 place-items-center rounded-full border-2 border-surface bg-accent text-xs font-semibold text-accent-foreground"
              >
                {`${p.firstName.charAt(0)}${p.lastName.charAt(0)}`}
              </li>
            ))}
          </ul>
        </div>
      </State>
    </Card>
  );
}
