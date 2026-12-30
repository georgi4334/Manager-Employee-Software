import type { Department } from '@intime/contracts';
import { Building2, CornerLeftUp, Network, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useChart } from '@/api/organization/get-chart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { Tile } from '@/components/ui/tiles';
import { BottomToast } from '@/components/ui/toast';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { usePermission } from '@/lib/authorization';
import { useDeleteDepartment } from '../api/delete-department';
import { useDepartments } from '../api/get-departments';
import { useOrgErrors } from '../hooks/use-org-errors';
import { usePersonName } from '../hooks/use-person-name';
import { CardActions, LeaderLine } from './card-parts';
import { DeleteDialog } from './delete-dialog';
import { DepartmentForm } from './department-form';

const GRID = 'grid gap-4 md:grid-cols-2';

export function DepartmentsTab() {
  const { t } = useTranslation(['organization', 'common']);
  const errors = useOrgErrors();
  const canManage = usePermission('org.manage');
  const departments = useDepartments();
  const chart = useChart();
  const editing = useItemDialog<Department>();
  const deleting = useItemDialog<Department>();
  const remove = useDeleteDepartment(deleting.item?.id ?? '');
  const [toast, setToast] = useState<{ text: string; stamp: number } | null>(null);
  const say = (text: string) => setToast({ text, stamp: Date.now() });
  // The form needs the people list for its select before it can show the current values.
  const canEdit = canManage && chart.isSuccess;
  const list = departments.data ?? [];
  const nameOf = new Map(list.map((d) => [d.id, d.name]));

  return (
    <div className="space-y-4">
      {canEdit && departments.isSuccess && (
        <div className="flex justify-end">
          <Button aria-haspopup="dialog" onClick={() => editing.show()}>
            <Plus className="size-4" aria-hidden="true" />
            {t('departments.add')}
          </Button>
        </div>
      )}
      <Modal
        open={editing.open}
        onClose={editing.close}
        title={t(editing.item ? 'departments.editTitle' : 'departments.newTitle')}
        subtitle={editing.item?.name}
      >
        <DepartmentForm
          key={editing.stamp}
          department={editing.item}
          departments={list}
          people={chart.data?.nodes ?? []}
          onCancel={editing.close}
          onSaved={(name) => {
            editing.close();
            say(t(editing.item ? 'departments.saved' : 'departments.created', { name }));
          }}
        />
      </Modal>
      <DeleteDialog
        open={deleting.open}
        name={deleting.item?.name ?? ''}
        remove={remove}
        onClose={deleting.close}
        onDeleted={() => {
          deleting.close();
          say(t('departments.deleted', { name: deleting.item?.name ?? '' }));
        }}
      />
      <BottomToast
        message={toast?.text ?? null}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('dismiss')}
        onDismiss={() => setToast(null)}
      />

      {departments.isPending && (
        <SkeletonGroup label={t('loading')} className={GRID}>
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-44 rounded-xl" />
          ))}
        </SkeletonGroup>
      )}
      {departments.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(departments.error)}</Alert>
          <Button onClick={() => void departments.refetch()}>{t('common:retry')}</Button>
        </Card>
      )}
      {departments.isSuccess &&
        (list.length === 0 ? (
          <Card>
            <p className="text-center text-sm text-muted-foreground">{t('departments.empty')}</p>
          </Card>
        ) : (
          <ul className={GRID} aria-label={t('departments.list')}>
            {list.map((department) => (
              <DepartmentCard
                key={department.id}
                department={department}
                parentName={department.parentId ? nameOf.get(department.parentId) : undefined}
                onEdit={canEdit ? () => editing.show(department) : undefined}
                onDelete={canManage ? () => deleting.show(department) : undefined}
              />
            ))}
          </ul>
        ))}
    </div>
  );
}

function DepartmentCard({
  department,
  parentName,
  onEdit,
  onDelete,
}: {
  department: Department;
  parentName?: string;
  /** Left out when the viewer may not do it; the tab owns the dialogs. */
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation('organization');
  const personName = usePersonName();
  const { name, head } = department;

  return (
    <li className="flex flex-col gap-3 rounded-xl glass p-4">
      <div className="flex items-start gap-3">
        <Tile>
          <Building2 className="size-5" />
        </Tile>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="break-words text-base font-semibold leading-snug">{name}</h2>
          {parentName && (
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <CornerLeftUp className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">
                {t('departments.parent', { name: parentName })}
              </span>
            </p>
          )}
        </div>
      </div>
      <LeaderLine
        person={head}
        text={head ? t('departments.head', { name: personName(head) }) : t('noHead')}
      />
      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border pt-3 text-sm">
        <span className="flex items-center gap-1.5">
          <Users className="size-4 shrink-0" aria-hidden="true" />
          {t('departments.counts', { count: department.employeeCount })}
        </span>
        <span className="flex items-center gap-1.5">
          <Network className="size-4 shrink-0" aria-hidden="true" />
          {t('departments.teamCount', { count: department.teamCount })}
        </span>
      </div>
      <CardActions name={name} onEdit={onEdit} onDelete={onDelete} />
    </li>
  );
}
