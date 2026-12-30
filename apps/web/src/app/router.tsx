import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router';
import { AcceptInvitationPage } from '@/features/auth/AcceptInvitationPage';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { PublicOnly } from '@/features/auth/PublicOnly';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { RequireAuth } from '@/features/auth/RequireAuth';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { EmployeeDetailPage } from '@/features/employees/EmployeeDetailPage';
import { EmployeeFormPage } from '@/features/employees/EmployeeFormPage';
import { EmployeesPage } from '@/features/employees/EmployeesPage';
import { MyProfilePage } from '@/features/employees/MyProfilePage';
import { AttendancePage } from '@/features/attendance/AttendancePage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { GoalDetailPage } from '@/features/goals/GoalDetailPage';
import { ReviewDetailPage } from '@/features/reviews/ReviewDetailPage';
import { ReviewsPage } from '@/features/reviews/ReviewsPage';
import { SkillsPage } from '@/features/skills/SkillsPage';
import { ChecklistsPage } from '@/features/checklists/ChecklistsPage';
import { ChecklistDetailPage } from '@/features/checklists/ChecklistDetailPage';
import { TemplateEditorPage } from '@/features/checklists/TemplateEditorPage';
import { FeedbackPage } from '@/features/feedback/FeedbackPage';
import { MeetingDetailPage } from '@/features/one-on-ones/MeetingDetailPage';
import { MeetingsPage } from '@/features/one-on-ones/MeetingsPage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { RetentionPage } from '@/features/retention/RetentionPage';
import { AuditLogPage } from '@/features/audit/AuditLogPage';
import { WorkspaceSettingsPage } from '@/features/workspace/WorkspaceSettingsPage';
import { NewRolePage } from '@/features/roles/NewRolePage';
import { RoleDetailPage } from '@/features/roles/RoleDetailPage';
import { RolesPage } from '@/features/roles/RolesPage';
import { AssistantPage } from '@/features/assistant/AssistantPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { CapacityPage } from '@/features/capacity/CapacityPage';
import { ProjectDetailPage } from '@/features/projects/ProjectDetailPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { TasksPage } from '@/features/tasks/TasksPage';
import { TimePage } from '@/features/time/TimePage';
import { LeavePage } from '@/features/leave/LeavePage';
import { OrganizationPage } from '@/features/organization/OrganizationPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { NotFoundPage } from '@/features/not-found/NotFoundPage';
import { NotificationSettingsPage } from '@/features/notifications/NotificationSettingsPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { InboxPage } from '@/features/inbox/InboxPage';
import { ModulePlaceholderPage } from '@/features/placeholder/ModulePlaceholderPage';
import { NAV_ITEMS } from './nav';
import { AppShell } from './layout/AppShell';

/** Modules that have real pages; the others still show the placeholder. */
const IMPLEMENTED_PATHS = [
  '/employees',
  '/organization',
  '/leave',
  '/attendance',
  '/calendar',
  '/projects',
  '/tasks',
  '/time',
  '/capacity',
  '/goals',
  '/one-on-ones',
  '/feedback',
  '/skills',
  '/reviews',
  '/analytics',
  '/assistant',
  '/retention',
  '/audit-log',
  '/settings/workspace',
  '/roles',
  '/inbox',
  '/checklists',
];

export const routes: RouteObject[] = [
  {
    // Public pages: sign in, forgotten password, one-time links.
    element: <AuthLayout />,
    children: [
      {
        element: <PublicOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'accept-invitation', element: <AcceptInvitationPage /> },
    ],
  },
  {
    // Everything else needs a signed-in user.
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          ...NAV_ITEMS.filter(
            (item) => item.path !== '/' && !IMPLEMENTED_PATHS.includes(item.path),
          ).map((item) => ({
            // Users without the item's permission see "no access" instead of the screen.
            element: item.permission ? (
              <RequirePermission permission={item.permission} />
            ) : undefined,
            children: [
              {
                path: item.path.slice(1),
                element: <ModulePlaceholderPage labelKey={item.labelKey} />,
              },
            ],
          })),
          {
            element: <RequirePermission permission="employee.view_directory" />,
            children: [
              { path: 'employees', element: <EmployeesPage /> },
              { path: 'employees/:id', element: <EmployeeDetailPage /> },
            ],
          },
          {
            element: <RequirePermission permission="project.view" />,
            children: [
              { path: 'projects', element: <ProjectsPage /> },
              { path: 'projects/:id', element: <ProjectDetailPage /> },
            ],
          },
          {
            element: <RequirePermission permission="task.view" />,
            children: [{ path: 'tasks', element: <TasksPage /> }],
          },
          {
            element: <RequirePermission permission="goal.view" />,
            children: [
              { path: 'goals', element: <GoalsPage /> },
              { path: 'goals/:id', element: <GoalDetailPage /> },
            ],
          },
          {
            element: <RequirePermission permission="one_on_one.manage" />,
            children: [
              { path: 'one-on-ones', element: <MeetingsPage /> },
              { path: 'one-on-ones/:id', element: <MeetingDetailPage /> },
            ],
          },
          {
            element: <RequirePermission permission={['feedback.give', 'feedback.view_received']} />,
            children: [{ path: 'feedback', element: <FeedbackPage /> }],
          },
          {
            element: <RequirePermission permission="skill.view" />,
            children: [{ path: 'skills', element: <SkillsPage /> }],
          },
          // No route guard: assignees open their checklist and to-dos whatever their grants; the API decides what they
          // see (ADR 0040), and an invisible checklist answers 404.
          { path: 'checklists', element: <ChecklistsPage /> },
          { path: 'checklists/:id', element: <ChecklistDetailPage /> },
          {
            element: <RequirePermission permission="checklist.manage_templates" />,
            children: [
              // A new template is a dialog on the Templates tab; the old address leads there.
              {
                path: 'checklists/templates/new',
                element: <Navigate to="/checklists?tab=templates" replace />,
              },
              { path: 'checklists/templates/:id', element: <TemplateEditorPage /> },
            ],
          },
          {
            element: <RequirePermission permission="review.view" />,
            children: [
              { path: 'reviews', element: <ReviewsPage /> },
              { path: 'reviews/:id', element: <ReviewDetailPage /> },
            ],
          },
          {
            element: <RequirePermission permission="gdpr.manage_retention" />,
            children: [{ path: 'retention', element: <RetentionPage /> }],
          },
          {
            element: <RequirePermission permission="admin.audit_log.view" />,
            children: [{ path: 'audit-log', element: <AuditLogPage /> }],
          },
          {
            element: <RequirePermission permission="admin.tenant.settings" />,
            children: [{ path: 'settings/workspace', element: <WorkspaceSettingsPage /> }],
          },
          {
            element: <RequirePermission permission="admin.role.view" />,
            children: [
              { path: 'roles', element: <RolesPage /> },
              { path: 'roles/:id', element: <RoleDetailPage /> },
            ],
          },
          {
            element: <RequirePermission permission="admin.role.manage" />,
            children: [{ path: 'roles/new', element: <NewRolePage /> }],
          },
          {
            element: <RequirePermission permission="ai.use" />,
            children: [{ path: 'assistant', element: <AssistantPage /> }],
          },
          {
            element: <RequirePermission permission="analytics.view_team" />,
            children: [{ path: 'analytics', element: <AnalyticsPage /> }],
          },
          {
            element: <RequirePermission permission="capacity.view" />,
            children: [{ path: 'capacity', element: <CapacityPage /> }],
          },
          {
            element: <RequirePermission permission={['time.log', 'time.view']} />,
            children: [{ path: 'time', element: <TimePage /> }],
          },
          {
            element: (
              <RequirePermission permission={['calendar.manage_own', 'calendar.view_free_busy']} />
            ),
            children: [{ path: 'calendar', element: <CalendarPage /> }],
          },
          {
            element: <RequirePermission permission={['attendance.record', 'attendance.view']} />,
            children: [{ path: 'attendance', element: <AttendancePage /> }],
          },
          {
            element: <RequirePermission permission={['leave.request', 'leave.view']} />,
            children: [{ path: 'leave', element: <LeavePage /> }],
          },
          {
            element: <RequirePermission permission="org.view" />,
            children: [{ path: 'organization', element: <OrganizationPage /> }],
          },
          {
            element: <RequirePermission permission="employee.create" />,
            children: [{ path: 'employees/new', element: <EmployeeFormPage /> }],
          },
          {
            element: <RequirePermission permission="employee.update" />,
            children: [{ path: 'employees/:id/edit', element: <EmployeeFormPage /> }],
          },
          { path: 'profile', element: <MyProfilePage /> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'inbox', element: <InboxPage /> },
          {
            element: <RequirePermission permission="notification.manage_own_prefs" />,
            children: [{ path: 'notifications/settings', element: <NotificationSettingsPage /> }],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const createAppRouter = () => createBrowserRouter(routes);
export const createTestRouter = (
  initialEntries: NonNullable<Parameters<typeof createMemoryRouter>[1]>['initialEntries'],
) => createMemoryRouter(routes, { initialEntries });
