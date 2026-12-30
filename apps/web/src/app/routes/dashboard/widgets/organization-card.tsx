import { Network } from 'lucide-react';
import { useTeams } from '@/api/organization/get-teams';
import { paths } from '@/config/paths';
import { Rows, Row } from '@/features/dashboard/components/ui';
import { useDepartments } from '@/features/organization/api/get-departments';
import { formatNumber } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

export function OrganizationCard() {
  const { t, language } = useLang();
  const departments = useDepartments();
  const teams = useTeams();
  return (
    <Card id="organization" icon={Network} to={paths.organization.getHref()}>
      <State
        query={{
          isPending: departments.isPending || teams.isPending,
          isError: departments.isError || teams.isError,
        }}
      >
        <Rows>
          <Row
            title={t('widgets.organization.departments')}
            aside={formatNumber(departments.data?.length ?? 0, language)}
          />
          <Row
            title={t('widgets.organization.teams')}
            aside={formatNumber(teams.data?.length ?? 0, language)}
          />
        </Rows>
      </State>
    </Card>
  );
}
