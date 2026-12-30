import { Outlet } from 'react-router';
import { ForbiddenPage } from '@/components/errors/forbidden';
import { usePermission, type PermissionRequirement } from '@/lib/authorization';

/** Route wrapper: users without the permission see the "no access" page instead of the screen. */
export function RequirePermission({ permission }: { permission: PermissionRequirement }) {
  return usePermission(permission) ? <Outlet /> : <ForbiddenPage />;
}
