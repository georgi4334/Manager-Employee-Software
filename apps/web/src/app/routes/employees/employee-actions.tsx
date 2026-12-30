import type { Employee } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { paths } from '@/config/paths';
import { useReactivateEmployee } from '@/features/employees/api/reactivate-employee';
import { DeactivatePanel } from '@/features/employees/components/deactivate-panel';
import { InvitePanel } from '@/features/employees/components/invite-panel';
import { useEmployeeErrors } from '@/features/employees/hooks/use-employee-messages';
import { AssignmentPanel } from '@/features/organization/components/assignment-panel';
import { usePermission } from '@/lib/authorization';

type Panel = 'invite' | 'deactivate' | 'assign' | null;

/** Buttons for people who may manage employees. Hidden for everyone else (the API refuses them anyway). */
export function EmployeeActions({ employee }: { employee: Employee }) {
  const { t } = useTranslation('employees');
  const errors = useEmployeeErrors();
  const canEdit = usePermission('employee.update');
  const canInvite = usePermission('admin.user.invite');
  const canDeactivate = usePermission('employee.deactivate');
  const canOrganize = usePermission('org.manage');
  const { t: tOrg } = useTranslation('organization');
  const [panel, setPanel] = useState<Panel>(null);
  const reactivate = useReactivateEmployee(employee.id);
  const [notice, setNotice] = useState<string | null>(null);

  const accountStatus = employee.profile?.accountStatus ?? null;
  const showInvite =
    canInvite &&
    employee.status === 'active' &&
    (accountStatus === null || accountStatus === 'invited');
  const showEdit = canEdit && employee.profile !== null;
  const showAssign = canOrganize && employee.status === 'active';
  // An erased record is a placeholder for statutory data and stays as it is (ADR 0011).
  if (employee.erased) return null;
  if (!showEdit && !showInvite && !canDeactivate && !showAssign) return null;

  const name = `${employee.firstName} ${employee.lastName}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {showEdit && (
          <Button asChild variant="secondary">
            <Link to={paths.employees.edit.getHref(employee.id)}>{t('actions.edit')}</Link>
          </Button>
        )}
        {showAssign && (
          <Button
            variant="secondary"
            onClick={() => setPanel(panel === 'assign' ? null : 'assign')}
          >
            {tOrg('actions.change')}
          </Button>
        )}
        {showInvite && (
          <Button
            variant="secondary"
            onClick={() => setPanel(panel === 'invite' ? null : 'invite')}
          >
            {accountStatus === 'invited' ? t('actions.resendInvite') : t('actions.invite')}
          </Button>
        )}
        {canDeactivate &&
          !employee.isSelf &&
          (employee.status === 'active' ? (
            <Button
              variant="secondary"
              onClick={() => setPanel(panel === 'deactivate' ? null : 'deactivate')}
            >
              {t('actions.deactivate')}
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={reactivate.isPending}
              onClick={() =>
                reactivate.mutate(undefined, { onSuccess: () => setNotice(t('reactivated')) })
              }
            >
              {t('actions.reactivate')}
            </Button>
          ))}
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {reactivate.isError && <Alert tone="danger">{errors.apiError(reactivate.error)}</Alert>}

      {panel === 'invite' && (
        <InvitePanel
          employee={employee}
          name={name}
          onDone={(message) => {
            setPanel(null);
            setNotice(message);
          }}
        />
      )}
      {panel === 'assign' && <AssignmentPanel employee={employee} onDone={() => setPanel(null)} />}
      {panel === 'deactivate' && (
        <DeactivatePanel employee={employee} name={name} onClose={() => setPanel(null)} />
      )}
    </div>
  );
}
