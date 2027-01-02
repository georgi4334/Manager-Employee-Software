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
  attendance: { uses: ['audit', 'notifications'], exposes: [] },
  audit: { uses: [], exposes: ['audit.service'] },
  auth: {
    uses: ['notifications', 'roles'],
    exposes: ['auth.guard', 'crypto', 'invitation.service', 'session.service'],
  },
  // The restore is for the command in src/cli.
  backup: { uses: ['notifications'], exposes: ['backup-restore'] },
  calendar: {
    uses: ['audit', 'leave', 'notifications', 'schedules'],
    exposes: ['calendar.service'],
  },
  // The public address reads through the services of the modules whose data it shows (ADR 0054).
  'calendar-link': {
    uses: ['auth', 'calendar', 'leave', 'notifications', 'one-on-ones', 'roles'],
    exposes: [],
  },
  capacity: { uses: ['leave', 'projects', 'schedules'], exposes: ['capacity.service'] },
  checklists: { uses: ['audit', 'notifications'], exposes: [] },
  compensation: { uses: ['audit'], exposes: [] },
  dashboard: { uses: ['audit'], exposes: [] },
  employees: {
    uses: ['audit', 'auth', 'organization', 'roles', 'users'],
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
  notifications: { uses: [], exposes: ['outbox.service', 'sweep'] },
  'one-on-ones': { uses: ['notifications'], exposes: ['one-on-ones.service'] },
  organization: { uses: ['audit'], exposes: ['organization.service'] },
  privacy: { uses: ['audit', 'notifications'], exposes: [] },
  projects: {
    uses: ['audit', 'notifications', 'roles'],
    exposes: ['project-access.service', 'tasks.service'],
  },
  requests: { uses: ['audit', 'notifications'], exposes: ['request-kinds.service'] },
  reviews: { uses: ['audit', 'notifications'], exposes: [] },
  roles: {
    uses: ['audit'],
    exposes: ['permissions.service', 'system-roles.service', 'user-roles.service'],
  },
  schedules: { uses: ['audit'], exposes: ['schedules.service'] },
  skills: { uses: ['audit'], exposes: [] },
  // Away days come from approved leave, holidays and working hours (ADR 0056).
  'team-week': { uses: ['leave', 'notifications', 'schedules'], exposes: [] },
  tenants: {
    uses: ['audit', 'auth', 'leave', 'requests', 'roles'],
    // For the commands in src/cli.
    exposes: [
      'demo-seed.service',
      'role-grant.service',
      'role-sync.service',
      'tenant-provisioning.service',
    ],
  },
  time: { uses: ['audit', 'notifications'], exposes: [] },
  users: { uses: ['audit', 'auth', 'notifications', 'roles'], exposes: ['users.service'] },
  workspace: { uses: ['audit'], exposes: [] },
};

/**
 * Cycles that exist on purpose, each as `{ modules: [...], why: '...' }`. There are none: any cycle fails the test, and
 * so does a listed one that is gone.
 */
export const ALLOWED_CYCLES = [];
