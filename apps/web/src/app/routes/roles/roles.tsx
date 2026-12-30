import { buildRoleTree, type RoleListItem } from '@intime/contracts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { paths } from '@/config/paths';
import { useRoles } from '@/features/roles/api/get-roles';
import { MoveRoleDialog } from '@/features/roles/components/move-role-dialog';
import { RoleTree } from '@/features/roles/components/role-tree';
import { useRoleErrors } from '@/features/roles/hooks/use-role-errors';
import { usePermission } from '@/lib/authorization';

/** The roles of the workspace as a tree (ADR 0031, 0036): system roles to look at, custom roles to change. */
export default function RolesPage() {
  const { t } = useTranslation('roles');
  const errors = useRoleErrors();
  const query = useRoles();
  const canManage = usePermission('admin.role.manage');
  const tree = useMemo(() => buildRoleTree(query.data ?? []), [query.data]);
  const [moving, setMoving] = useState<RoleListItem | null>(null);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        {canManage && (
          <Button asChild>
            <Link to={paths.roles.new.getHref()}>{t('new')}</Link>
          </Button>
        )}
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">{t('intro')}</p>
      <p className="max-w-3xl text-sm text-muted-foreground">{t('tree.hint')}</p>
      {query.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-6">
          <Skeleton className="mx-auto h-36 max-w-sm rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((n) => (
              <Skeleton key={n} className="h-36 rounded-xl" />
            ))}
          </div>
        </SkeletonGroup>
      )}
      {query.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(query.error)}</Alert>
          <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
        </Card>
      )}
      {query.data && <RoleTree nodes={tree} canManage={canManage} onMove={setMoving} />}
      <MoveRoleDialog role={moving} roles={query.data ?? []} onClose={() => setMoving(null)} />
    </div>
  );
}
