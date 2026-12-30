import { ShieldCheck } from 'lucide-react';
import { paths } from '@/config/paths';
import { Rows, Row } from '@/features/dashboard/components/ui';
import { useRoles } from '@/features/roles/api/get-roles';
import { useLang, Card, State } from './widget-parts';

export function RolesCard() {
  const { t } = useLang();
  const query = useRoles();
  return (
    <Card id="roles" icon={ShieldCheck} to={paths.roles.list.getHref()}>
      <State query={query}>
        <Rows>
          {(query.data ?? []).slice(0, 5).map((r) => (
            <Row
              key={r.id}
              title={r.name}
              aside={t('widgets.roles.people', { count: r.userCount })}
            />
          ))}
        </Rows>
      </State>
    </Card>
  );
}
