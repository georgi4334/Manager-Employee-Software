import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { PublicOnly } from '@/app/guards/public-only';
import { RequireAuth } from '@/app/guards/require-auth';
import { RequirePermission } from '@/app/guards/require-permission';
import { AppShell } from '@/app/layout/app-shell';
import { PageError, PageLoading } from '@/app/layout/page-states';
import { AppError } from '@/components/errors/app-error';
import { AuthLayout } from '@/components/layouts/auth-layout';
import { Splash } from '@/components/ui/splash';
import { paths } from '@/config/paths';
import type { PermissionRequirement } from '@/lib/authorization';
import { page } from './page-loading';

/** Cosmetic like every check in the browser: the API decides (docs/adr/0003-roles-and-permissions.md). */
const needs = (permission: PermissionRequirement, ...children: RouteObject[]): RouteObject => ({
  element: <RequirePermission permission={permission} />,
  children,
});

/** Public pages: sign in, forgotten password, one-time links. */
const publicPages: RouteObject[] = [
  {
    element: <PublicOnly />,
    children: [
      page(paths.login, () => import('@/app/routes/auth/login')),
      page(paths.forgotPassword, () => import('@/app/routes/auth/forgot-password')),
    ],
  },
  page(paths.resetPassword, () => import('@/app/routes/auth/reset-password')),
  page(paths.acceptInvitation, () => import('@/app/routes/auth/accept-invitation')),
];

/** Everything else needs a signed-in user and stands inside the menu. */
const appPages: RouteObject[] = [
  page(paths.dashboard, () => import('@/app/routes/dashboard/dashboard')),
  page(paths.inbox, () => import('@/app/routes/inbox/inbox')),
  page(paths.profile, () => import('@/app/routes/employees/my-profile')),
  page(paths.notifications.list, () => import('@/app/routes/notifications/notifications')),
  needs(
    'notification.manage_own_prefs',
    page(
      paths.notifications.settings,
      () => import('@/app/routes/notifications/notification-settings'),
    ),
  ),
  needs(
    'ai.use',
    page(paths.assistant, () => import('@/app/routes/assistant/assistant')),
  ),

  needs(
    ['attendance.record', 'attendance.view'],
    page(paths.attendance, () => import('@/app/routes/attendance/attendance')),
  ),
  needs(
    ['leave.request', 'leave.view'],
    page(paths.leave, () => import('@/app/routes/leave/leave')),
  ),
  needs(
    ['calendar.manage_own', 'calendar.view_free_busy'],
    page(paths.calendar, () => import('@/app/routes/calendar/calendar')),
  ),
  needs(
    ['time.log', 'time.view'],
    page(paths.time, () => import('@/app/routes/time/time')),
  ),
  // No route guard: a kind can name anybody, whatever their grants (ADR 0055); the API decides what they see.
  page(paths.requests, () => import('@/app/routes/requests/requests')),

  needs(
    'project.view',
    page(paths.projects.list, () => import('@/app/routes/projects/projects')),
    page(paths.projects.detail, () => import('@/app/routes/projects/project')),
  ),
  needs(
    'task.view',
    page(paths.tasks, () => import('@/app/routes/tasks/tasks')),
  ),
  needs(
    'capacity.view',
    page(paths.capacity, () => import('@/app/routes/capacity/capacity')),
  ),

  needs(
    'employee.view_directory',
    page(paths.employees.list, () => import('@/app/routes/employees/employees')),
    page(paths.employees.detail, () => import('@/app/routes/employees/employee')),
  ),
  needs(
    'employee.create',
    page(paths.employees.new, () => import('@/app/routes/employees/employee-form')),
  ),
  needs(
    'employee.update',
    page(paths.employees.edit, () => import('@/app/routes/employees/employee-form')),
  ),
  needs(
    'org.view',
    page(paths.organization, () => import('@/app/routes/organization/organization')),
  ),
  // No route guard: assignees open their checklist and to-dos whatever their grants; the API decides what they see
  // (ADR 0040), and an invisible checklist answers 404.
  page(paths.checklists.list, () => import('@/app/routes/checklists/checklists')),
  page(paths.checklists.detail, () => import('@/app/routes/checklists/checklist')),
  needs(
    'checklist.manage_templates',
    // A new template is a dialog on the Templates tab; the old address leads there.
    {
      path: paths.checklists.newTemplate.path,
      element: <Navigate to={paths.checklists.list.getHref({ tab: 'templates' })} replace />,
    },
    page(paths.checklists.template, () => import('@/app/routes/checklists/template')),
  ),

  needs(
    'goal.view',
    page(paths.goals.list, () => import('@/app/routes/goals/goals')),
    page(paths.goals.detail, () => import('@/app/routes/goals/goal')),
  ),
  needs(
    'one_on_one.manage',
    page(paths.oneOnOnes.list, () => import('@/app/routes/one-on-ones/meetings')),
    page(paths.oneOnOnes.detail, () => import('@/app/routes/one-on-ones/meeting')),
  ),
  needs(
    ['feedback.give', 'feedback.view_received'],
    page(paths.feedback, () => import('@/app/routes/feedback/feedback')),
  ),
  needs(
    'skill.view',
    page(paths.skills, () => import('@/app/routes/skills/skills')),
  ),
  needs(
    'review.view',
    page(paths.reviews.list, () => import('@/app/routes/reviews/reviews')),
    page(paths.reviews.detail, () => import('@/app/routes/reviews/review')),
  ),

  needs(
    'analytics.view_team',
    page(paths.analytics, () => import('@/app/routes/analytics/analytics')),
  ),
  needs(
    'admin.role.view',
    page(paths.roles.list, () => import('@/app/routes/roles/roles')),
    page(paths.roles.detail, () => import('@/app/routes/roles/role')),
  ),
  needs(
    'admin.role.manage',
    page(paths.roles.new, () => import('@/app/routes/roles/new-role')),
  ),
  needs(
    'gdpr.manage_retention',
    page(paths.retention, () => import('@/app/routes/retention/retention')),
  ),
  needs(
    'admin.audit_log.view',
    page(paths.auditLog, () => import('@/app/routes/audit-log/audit-log')),
  ),
  needs(
    'admin.tenant.settings',
    page(
      paths.settings.workspace,
      () => import('@/app/routes/workspace-settings/workspace-settings'),
    ),
  ),
  page({ path: '*' }, () => import('@/app/routes/not-found')),
];

/**
 * An error stops at the nearest boundary: a broken page leaves the menu usable, and only an error in the frame itself
 * takes the whole screen.
 */
export const routes: RouteObject[] = [
  {
    ErrorBoundary: AppError,
    children: [
      {
        element: <AuthLayout />,
        children: [{ ErrorBoundary: PageError, HydrateFallback: Splash, children: publicPages }],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { ErrorBoundary: PageError, HydrateFallback: PageLoading, children: appPages },
            ],
          },
        ],
      },
    ],
  },
];

export const createAppRouter = () => createBrowserRouter(routes);
