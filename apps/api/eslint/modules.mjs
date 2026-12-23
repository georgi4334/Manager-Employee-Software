/*
 * The API's modules (apps/api/src/modules/<name>) and how they depend on each other (docs/adr/0047-module-boundaries.md).
 * - uses: the modules this one may import from.
 * - exposes: the files (path inside the module, without extension) that other modules and the entry points may import,
 *   besides the Nest module files (`*.module`). Everything else is internal to the module.
 * The `intime/module-boundaries` lint rule enforces it; test/module-boundaries.test.ts fails on unused entries and on
 * any cycle that is not listed below.
 */
export const MODULES = {
  ai: { uses: ['audit', 'capacity', 'goals', 'leave', 'projects'], exposes: [] },
  analytics: { uses: ['projects'], exposes: [] },
  attendance: { uses: ['audit', 'notifications'], exposes: ['auto-checkout'] },
  audit: { uses: [], exposes: ['audit.service'] },
  auth: { uses: ['roles'], exposes: ['auth.guard', 'invitation.service', 'session.service'] },
  calendar: { uses: ['audit', 'leave', 'notifications', 'schedules'], exposes: [] },
  capacity: { uses: ['leave', 'projects', 'schedules'], exposes: ['capacity.service'] },
  checklists: { uses: ['audit', 'notifications'], exposes: ['checklists.service'] },
  compensation: { uses: ['audit'], exposes: [] },
  dashboard: { uses: ['audit'], exposes: [] },
  employees: {
    uses: [
      'audit',
      'auth',
      'checklists',
      'goals',
      'leave',
      'one-on-ones',
      'organization',
      'projects',
      'roles',
      'time',
      'users',
    ],
    exposes: [],
  },
  feedback: { uses: ['audit', 'notifications'], exposes: [] },
  goals: { uses: ['audit', 'notifications'], exposes: ['goals.service'] },
  health: { uses: [], exposes: [] },
  leave: {
    uses: ['audit', 'notifications', 'projects', 'roles'],
    exposes: [
      'leave-balances.service',
      'leave-requests.service',
      'leave-settings.service',
      'leave-types.service',
    ],
  },
  notifications: { uses: ['attendance', 'privacy'], exposes: ['outbox.service'] },
  'one-on-ones': { uses: ['notifications'], exposes: ['one-on-ones.service'] },
  organization: { uses: ['audit'], exposes: ['organization.service'] },
  privacy: { uses: ['audit'], exposes: ['retention.runner'] },
  projects: {
    uses: ['audit', 'notifications'],
    exposes: ['assignments.service', 'project-access.service', 'tasks.service'],
  },
  reviews: { uses: ['audit', 'notifications'], exposes: [] },
  roles: {
    uses: ['audit'],
    exposes: ['permissions.service', 'system-roles.service', 'user-roles.service'],
  },
  schedules: { uses: ['audit'], exposes: ['schedules.service'] },
  skills: { uses: ['audit'], exposes: [] },
  tenants: {
    uses: ['audit', 'auth', 'leave', 'roles'],
    // For the commands in src/cli.
    exposes: [
      'demo-seed.service',
      'role-grant.service',
      'role-sync.service',
      'tenant-provisioning.service',
    ],
  },
  time: { uses: ['audit', 'notifications'], exposes: ['time.service'] },
  users: { uses: ['audit', 'auth', 'notifications', 'roles'], exposes: ['users.service'] },
  workspace: { uses: ['audit'], exposes: [] },
};

/** Cycles that exist on purpose, each with its reason. Any other cycle fails the test, and so does a listed one that is gone. */
export const ALLOWED_CYCLES = [
  {
    modules: ['attendance', 'notifications'],
    why:
      'The hourly sweep (notifications/delivery/reminders.service.ts) closes due auto check-outs with ' +
      'attendance/auto-checkout.ts, and attendance publishes through the outbox. auto-checkout.ts imports nothing ' +
      'from notifications (it is handed a notify callback), so no file imports another in a circle. The way out is ' +
      'a sweep that modules register their timed work with.',
  },
];
