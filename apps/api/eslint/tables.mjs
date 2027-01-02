/**
 * Who owns which table (docs/adr/0047-module-boundaries.md). Every table of `prisma/schema.prisma` has one owning module;
 * another module touches it only as declared here:
 * - owns: tables the module creates and changes;
 * - reads: other modules' tables it reads (directly or in raw SQL);
 * - writes: other modules' tables it also changes (reading included).
 * `test/table-ownership.test.ts` checks this against the code and fails on missing and on unused entries.
 *
 * @type {Record<string, { owns: readonly string[]; reads: readonly string[]; writes: readonly string[] }>}
 */
export const TABLES = {
  ai: {
    owns: [
      'ai_conversation',
      'ai_credential',
      'ai_message',
      'ai_user_setting',
      'ai_workspace_setting',
    ],
    reads: [],
    writes: [],
  },
  analytics: {
    owns: [],
    reads: [
      'attendance_record',
      'department',
      'employee',
      'goal',
      'leave_request',
      'leave_request_day',
      'project',
      'review',
      'review_cycle',
      'task',
      'time_entry',
      'timesheet',
    ],
    writes: [],
  },
  attendance: {
    owns: ['attendance_record'],
    reads: ['employee', 'leave_request_day', 'tenant'],
    writes: [],
  },
  audit: {
    owns: ['audit_log'],
    reads: ['employee', 'tenant'],
    writes: [],
  },
  auth: {
    // Invitations and sign-up create and finish accounts (ADR 0002).
    owns: ['auth_identity', 'auth_token', 'refresh_token', 'session'],
    reads: [],
    writes: ['app_user'],
  },
  backup: {
    // The daily backup reads every table, but by the catalog and not by name (ADR 0048).
    owns: [],
    reads: [],
    writes: [],
  },
  calendar: {
    owns: ['calendar_attendee', 'calendar_event', 'calendar_event_exception', 'calendar_reminder'],
    // 1:1s only as busy time in "Find a time" (ADR 0052).
    reads: ['employee', 'leave_request_day', 'one_on_one', 'team', 'team_member', 'tenant'],
    writes: [],
  },
  'calendar-link': {
    owns: ['calendar_link'],
    reads: ['employee', 'tenant'],
    writes: [],
  },
  capacity: {
    owns: [],
    reads: ['employee', 'leave_request_day', 'project', 'project_assignment', 'time_entry'],
    writes: [],
  },
  checklists: {
    owns: ['checklist', 'checklist_item', 'checklist_template', 'checklist_template_item'],
    reads: ['employee', 'tenant'],
    writes: [],
  },
  compensation: {
    owns: ['compensation'],
    reads: ['employee'],
    writes: [],
  },
  dashboard: {
    owns: ['dashboard_layout'],
    reads: [],
    writes: [],
  },
  employees: {
    owns: ['employee'],
    reads: ['app_user'],
    writes: [],
  },
  feedback: {
    owns: ['feedback'],
    reads: ['employee'],
    writes: [],
  },
  goals: {
    owns: ['goal', 'goal_update', 'key_result'],
    reads: ['employee', 'team', 'team_member'],
    writes: [],
  },
  health: {
    owns: [],
    reads: [],
    writes: [],
  },
  leave: {
    owns: [
      'holiday',
      'leave_approval',
      'leave_balance',
      'leave_policy',
      'leave_request',
      'leave_request_day',
      'leave_settings',
      'leave_type',
    ],
    reads: ['app_user', 'employee', 'milestone', 'project_assignment', 'task', 'tenant'],
    writes: [],
  },
  notifications: {
    owns: ['notification', 'notification_preference', 'outbox_event'],
    reads: ['app_user', 'tenant'],
    writes: [],
  },
  'one-on-ones': {
    owns: ['one_on_one', 'one_on_one_action_item', 'one_on_one_series'],
    reads: ['employee', 'tenant'],
    writes: [],
  },
  organization: {
    // The reporting line lives on `employee`; a removed team takes its team goals (ADR 0007, 0019).
    owns: ['department', 'team', 'team_member'],
    reads: [],
    writes: ['employee', 'goal'],
  },
  privacy: {
    // Export and erasure reach every table with personal data by design (ADR 0011); a new one is added here too.
    owns: ['retention_policy'],
    reads: ['leave_balance', 'project', 'task', 'tenant', 'timesheet'],
    writes: [
      'ai_conversation',
      'ai_credential',
      'ai_user_setting',
      'app_user',
      'attendance_record',
      'audit_log',
      'auth_identity',
      'auth_token',
      'calendar_attendee',
      'calendar_event',
      'calendar_link',
      'checklist',
      'checklist_item',
      'compensation',
      'employee',
      'employee_skill',
      'feedback',
      'goal',
      'goal_update',
      'leave_approval',
      'leave_request',
      'notification',
      'notification_preference',
      'one_on_one',
      'one_on_one_series',
      'outbox_event',
      'planned_day',
      'project_assignment',
      'request',
      'review',
      'session',
      'task_activity',
      'team_member',
      'time_entry',
      'user_role',
      'usual_week',
      'work_schedule',
    ],
  },
  projects: {
    owns: ['client', 'milestone', 'project', 'project_assignment', 'task', 'task_activity'],
    reads: ['employee'],
    writes: [],
  },
  requests: {
    owns: ['request', 'request_kind'],
    reads: ['app_user', 'employee'],
    writes: [],
  },
  reviews: {
    owns: ['review', 'review_competency', 'review_cycle', 'review_rating'],
    reads: ['employee'],
    writes: [],
  },
  roles: {
    owns: ['role', 'role_permission', 'user_role'],
    reads: ['app_user'],
    writes: [],
  },
  schedules: {
    owns: ['work_schedule'],
    reads: ['employee'],
    writes: [],
  },
  skills: {
    owns: ['employee_skill', 'skill', 'skill_category'],
    reads: ['employee'],
    writes: [],
  },
  'team-week': {
    owns: ['planned_day', 'usual_week'],
    reads: ['employee', 'leave_request', 'tenant'],
    writes: [],
  },
  tenants: {
    // Provisioning and the development-only demo seed (DemoSeedService) fill a workspace.
    owns: ['tenant'],
    reads: ['app_user', 'holiday', 'leave_type', 'request_kind', 'review_cycle', 'team'],
    writes: [
      'attendance_record',
      'checklist',
      'checklist_item',
      'checklist_template',
      'checklist_template_item',
      'employee',
      'goal',
      'leave_approval',
      'leave_request',
      'leave_request_day',
      'one_on_one',
      'one_on_one_action_item',
      'one_on_one_series',
      'planned_day',
      'project',
      'project_assignment',
      'request',
      'review',
      'review_rating',
      'task',
      'task_activity',
      'time_entry',
      'timesheet',
      'user_role',
      'usual_week',
    ],
  },
  time: {
    owns: ['time_entry', 'timesheet'],
    reads: [
      'attendance_record',
      'employee',
      'leave_request_day',
      'project',
      'project_assignment',
      'task',
    ],
    writes: [],
  },
  users: {
    owns: ['app_user'],
    reads: ['auth_identity', 'role'],
    writes: [],
  },
  workspace: {
    // The workspace settings page edits the tenant row and the default country of the leave settings (ADR 0043).
    owns: [],
    reads: [],
    writes: ['leave_settings', 'tenant'],
  },
};
