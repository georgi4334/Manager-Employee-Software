import {
  hasPermission,
  type GrantedPermissions,
  type PermissionCode,
  type PermissionScope,
} from '@intime/contracts';
import type { ReactNode } from 'react';
import { useCurrentUser } from './auth';

/** One permission, or several of which any one is enough. */
export type PermissionRequirement = PermissionCode | readonly PermissionCode[];

export function userHasPermission(
  granted: GrantedPermissions | undefined,
  requirement: PermissionRequirement,
  atLeast?: PermissionScope,
): boolean {
  const codes = typeof requirement === 'string' ? [requirement] : requirement;
  return codes.some((code) => hasPermission(granted, code, atLeast));
}

/**
 * Does the signed-in user hold the permission (optionally at least with a scope)? For showing and hiding UI
 * only: the API decides, and refuses what the user may not do.
 */
export function usePermission(
  requirement: PermissionRequirement,
  atLeast?: PermissionScope,
): boolean {
  const { data: user } = useCurrentUser();
  return userHasPermission(
    user?.permissions as GrantedPermissions | undefined,
    requirement,
    atLeast,
  );
}

interface CanProps {
  permission: PermissionRequirement;
  /** Require at least this scope (e.g. "team"). */
  atLeast?: PermissionScope;
  /** Shown instead when the user lacks the permission. Nothing by default. */
  fallback?: ReactNode;
  children: ReactNode;
}

/** Renders its children only for users who hold the permission. Cosmetic: the server is the authority. */
export function Can({ permission, atLeast, fallback = null, children }: CanProps) {
  return usePermission(permission, atLeast) ? <>{children}</> : <>{fallback}</>;
}
