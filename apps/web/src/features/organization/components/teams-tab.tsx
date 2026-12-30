import type { Team } from '@intime/contracts';
import { Building2, Plus, Users, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useChart } from '@/api/organization/get-chart';
import { useTeams } from '@/api/organization/get-teams';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { Modal } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { Chip, Tile } from '@/components/ui/tiles';
import { BottomToast } from '@/components/ui/toast';
import { paths } from '@/config/paths';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { usePermission } from '@/lib/authorization';
import { useDeleteTeam } from '../api/delete-team';
import { useDepartments } from '../api/get-departments';
import { useSetTeamMembers } from '../api/set-team-members';
import { useOrgErrors } from '../hooks/use-org-errors';
import { usePersonName } from '../hooks/use-person-name';
import { AddMembersForm } from './add-members-form';
import { CardActions, LeaderLine } from './card-parts';
import { DeleteDialog } from './delete-dialog';
import { TeamForm } from './team-form';

export function TeamsTab() {
  const { t } = useTranslation(['organization', 'common']);
  const errors = useOrgErrors();
  const canManage = usePermission('org.manage');
  const teams = useTeams();
  const departments = useDepartments();
  const chart = useChart();
  const editing = useItemDialog<Team>();
  const adding = useItemDialog<Team>();
  const deleting = useItemDialog<Team>();
  const remove = useDeleteTeam(deleting.item?.id ?? '');
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  const say = (text: string) => setToast({ text, stamp: Date.now() });
  const people = chart.data?.nodes ?? [];
  const departmentList = departments.data ?? [];
  const list = teams.data ?? [];
  // The dialogs need the people (and the form the departments) before they can offer a choice.
  const canAddMembers = canManage && chart.isSuccess;
  const canEdit = canAddMembers && departments.isSuccess;
  // The members as they are now, not as they were when the dialog opened: the whole list is sent.
  const growing = list.find((team) => team.id === adding.item?.id) ?? adding.item;

  return (
    <div className="space-y-4">
      {canEdit && teams.isSuccess && departmentList.length > 0 && (
        <div className="flex justify-end">
          <Button aria-haspopup="dialog" onClick={() => editing.show()}>
            <Plus className="size-4" aria-hidden="true" />
            {t('teams.add')}
          </Button>
        </div>
      )}
      <Modal
        open={editing.open}
        onClose={editing.close}
        title={t(editing.item ? 'teams.editTitle' : 'teams.newTitle')}
        subtitle={editing.item?.name}
      >
        <TeamForm
          key={editing.stamp}
          team={editing.item}
          departments={departmentList}
          people={people}
          onCancel={editing.close}
          onSaved={(name) => {
            editing.close();
            say(t(editing.item ? 'teams.saved' : 'teams.created', { name }));
          }}
        />
      </Modal>
      <Modal
        open={adding.open}
        onClose={adding.close}
        title={t('teams.addMembers')}
        subtitle={growing?.name}
      >
        {growing && (
          <AddMembersForm
            key={adding.stamp}
            team={growing}
            people={people}
            onCancel={adding.close}
            onAdded={adding.close}
          />
        )}
      </Modal>
      <DeleteDialog
        open={deleting.open}
        name={deleting.item?.name ?? ''}
        remove={remove}
        onClose={deleting.close}
        onDeleted={() => {
          deleting.close();
          say(t('teams.deleted', { name: deleting.item?.name ?? '' }));
        }}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />

      {teams.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-3">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-44 rounded-xl" />
          ))}
        </SkeletonGroup>
      )}
      {teams.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(teams.error)}</Alert>
          <Button onClick={() => void teams.refetch()}>{t('common:retry')}</Button>
        </Card>
      )}
      {teams.isSuccess &&
        (list.length === 0 ? (
          <Card>
            <p className="text-center text-sm text-muted-foreground">{t('teams.empty')}</p>
          </Card>
        ) : (
          <ul className="space-y-3" aria-label={t('teams.list')}>
            {list.map((team) => (
              <TeamCard
                key={team.id}
                team={team}
                canManage={canManage}
                onEdit={canEdit ? () => editing.show(team) : undefined}
                onAddMembers={canAddMembers ? () => adding.show(team) : undefined}
                onDelete={canManage ? () => deleting.show(team) : undefined}
              />
            ))}
          </ul>
        ))}
    </div>
  );
}

function TeamCard({
  team,
  canManage,
  onEdit,
  onAddMembers,
  onDelete,
}: {
  team: Team;
  canManage: boolean;
  /** Left out when the viewer may not do it; the tab owns the dialogs. */
  onEdit?: () => void;
  onAddMembers?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation('organization');
  const errors = useOrgErrors();
  const personName = usePersonName();
  const setMembers = useSetTeamMembers(team.id);
  const { name, lead, members } = team;

  return (
    <li className="space-y-3 rounded-xl glass p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Tile>
            <Users className="size-5" />
          </Tile>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="break-words text-base font-semibold leading-snug">{name}</h2>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
              <span className="flex min-w-0 items-center gap-1.5">
                <Building2 className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{team.department.name}</span>
              </span>
              <LeaderLine
                person={lead}
                text={lead ? t('teams.lead', { name: personName(lead) }) : t('noLead')}
              />
            </div>
          </div>
        </div>
        <CardActions name={name} onEdit={onEdit} onDelete={onDelete} />
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          {t('teams.members')}
          <Chip>{members.length}</Chip>
        </h3>
        <ul
          className="flex flex-wrap items-center gap-2"
          aria-label={t('teams.membersOf', { name })}
        >
          {members.length === 0 && (
            <li className="pr-1 text-sm text-muted-foreground">{t('teams.noMembers')}</li>
          )}
          {members.map((member) => (
            <li
              key={member.id}
              className="flex min-h-11 min-w-0 items-center rounded-full border border-border bg-surface text-sm font-medium shadow-card"
            >
              <Link
                to={paths.employees.detail.getHref(member.id)}
                className="flex min-h-11 min-w-0 items-center gap-2 rounded-full pl-1.5 pr-3 hover:underline"
              >
                <EmployeeAvatar
                  firstName={member.firstName}
                  lastName={member.lastName}
                  className="size-8 text-xs"
                />
                <span className="min-w-0 break-words">{personName(member)}</span>
              </Link>
              {canManage && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                  aria-label={t('teams.removeMember', { name: personName(member) })}
                  disabled={setMembers.isPending}
                  onClick={() =>
                    setMembers.mutate({
                      employeeIds: members.filter((m) => m.id !== member.id).map((m) => m.id),
                    })
                  }
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
          {onAddMembers && (
            <li>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={t('teams.addMembersTo', { name })}
                title={t('teams.addMembers')}
                onClick={onAddMembers}
                className="grid size-11 place-items-center rounded-full border border-dashed border-primary text-primary transition-colors hover:bg-accent"
              >
                <Plus className="size-5" aria-hidden="true" />
              </button>
            </li>
          )}
        </ul>
        {setMembers.isError && <Alert tone="danger">{errors.apiError(setMembers.error)}</Alert>}
      </div>
    </li>
  );
}
