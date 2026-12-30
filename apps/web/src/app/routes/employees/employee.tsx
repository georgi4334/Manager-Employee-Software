import type { Employee } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { BackLink } from '@/components/ui/back-link';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { SkeletonGroup, Skeleton } from '@/components/ui/skeleton';
import { TabList, TabPanel } from '@/components/ui/tabs';
import { paths } from '@/config/paths';
import { ChecklistsCard } from '@/features/checklists/components/checklists-card';
import { useEmployee } from '@/features/employees/api/get-employee';
import { CompensationCard } from '@/features/employees/components/compensation-card';
import {
  LimitedViewNote,
  EmploymentSection,
  PersonalSection,
} from '@/features/employees/components/employee-summary';
import { ProfileHeader } from '@/features/employees/components/profile-header';
import { WorkingHoursCard } from '@/features/employees/components/working-hours-card';
import { useEmployeeErrors } from '@/features/employees/hooks/use-employee-messages';
import { EmployeeDataPanel } from '@/features/privacy/components/employee-data-panel';
import { isApiError } from '@/lib/api-error';
import { usePermission } from '@/lib/authorization';
import { EmployeeActions } from './employee-actions';

export default function EmployeeDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation(['employees', 'common']);
  const errors = useEmployeeErrors();
  const query = useEmployee(id);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <BackLink to={paths.employees.list.getHref()}>{t('back')}</BackLink>

      {query.isPending && (
        <SkeletonGroup label={t('common:loading')} className="space-y-4">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </SkeletonGroup>
      )}
      {query.isError &&
        (isApiError(query.error, 'NOT_FOUND') ? (
          <Card className="space-y-1 text-center">
            <CardTitle>{t('notFoundTitle')}</CardTitle>
            <p className="text-sm text-muted-foreground">{t('notFoundText')}</p>
          </Card>
        ) : (
          <Card className="space-y-3 text-center">
            <Alert tone="danger">{errors.apiError(query.error)}</Alert>
            <Button onClick={() => void query.refetch()}>{t('common:retry')}</Button>
          </Card>
        ))}
      {query.data && <EmployeeView employee={query.data} />}
    </div>
  );
}

type Tab = 'work' | 'personal' | 'pay' | 'privacy';

/** Header, actions and the record in tabs; a tab is offered only when it has something the caller may see. */
function EmployeeView({ employee }: { employee: Employee }) {
  const { t } = useTranslation('employees');
  const [params, setParams] = useSearchParams();
  const canSeePay = usePermission('compensation.view');
  const canExport = usePermission('gdpr.export_employee');
  const canErase = usePermission('gdpr.erase_employee');
  const profile = employee.profile;

  const tabs: { name: Tab; label: string }[] = [
    ...(profile
      ? ([
          { name: 'work', label: t('tabs.work') },
          { name: 'personal', label: t('tabs.personal') },
        ] as const)
      : []),
    ...(canSeePay && !employee.erased ? ([{ name: 'pay', label: t('tabs.pay') }] as const) : []),
    ...(canExport ||
    (canErase && employee.status === 'inactive' && !employee.isSelf && !employee.erased)
      ? ([{ name: 'privacy', label: t('tabs.privacy') }] as const)
      : []),
  ];
  const requested = params.get('tab');
  const tab: Tab | undefined = tabs.find((x) => x.name === requested)?.name ?? tabs[0]?.name;

  return (
    <>
      <ProfileHeader employee={employee}>
        <EmployeeActions employee={employee} />
      </ProfileHeader>
      {tabs.length > 1 && (
        <TabList
          label={t('tabs.label')}
          tabs={tabs}
          value={tab ?? ''}
          idPrefix="employee"
          onChange={(name) =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current);
                if (name === tabs[0]?.name) next.delete('tab');
                else next.set('tab', name);
                return next;
              },
              { replace: true },
            )
          }
        />
      )}
      {!profile && <LimitedViewNote />}
      {/* Without the profile there is no Work tab; the API still decides whether checklists may be seen. */}
      {!profile && <ChecklistsCard employee={employee} />}
      {tab && (
        <TabPanel value={tabs.length > 1 ? tab : ''} idPrefix="employee">
          <div className="space-y-4">
            {tab === 'work' && profile && (
              <>
                <EmploymentSection employee={employee} profile={profile} />
                <WorkingHoursCard employee={employee} />
                <ChecklistsCard employee={employee} />
              </>
            )}
            {tab === 'personal' && profile && <PersonalSection profile={profile} />}
            {tab === 'pay' && <CompensationCard employee={employee} />}
            {tab === 'privacy' && <EmployeeDataPanel employee={employee} />}
          </div>
        </TabPanel>
      )}
    </>
  );
}
