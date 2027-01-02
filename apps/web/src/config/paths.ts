type Query = Record<string, string>;

const withQuery = (address: string, query?: Query) =>
  query ? `${address}?${new URLSearchParams(query)}` : address;

const page = <const P extends string>(path: P) => ({
  path,
  getHref: (query?: Query) => withQuery(path, query),
});

const itemPage = <const P extends `${string}/:id${string}`>(path: P) => ({
  path,
  getHref: (id: string, query?: Query) =>
    withQuery(path.replace(':id', encodeURIComponent(id)), query),
});

/** Every page of the app: `path` is the pattern for the router, `getHref` makes the address of a link. */
export const paths = {
  login: page('/login'),
  forgotPassword: page('/forgot-password'),
  resetPassword: page('/reset-password'),
  acceptInvitation: page('/accept-invitation'),

  dashboard: page('/'),
  inbox: page('/inbox'),
  assistant: page('/assistant'),
  profile: page('/profile'),
  notifications: {
    list: page('/notifications'),
    settings: page('/notifications/settings'),
  },

  attendance: page('/attendance'),
  leave: page('/leave'),
  calendar: page('/calendar'),
  time: page('/time'),
  requests: page('/requests'),

  projects: {
    list: page('/projects'),
    detail: itemPage('/projects/:id'),
  },
  tasks: page('/tasks'),
  capacity: page('/capacity'),

  employees: {
    list: page('/employees'),
    new: page('/employees/new'),
    detail: itemPage('/employees/:id'),
    edit: itemPage('/employees/:id/edit'),
  },
  organization: page('/organization'),
  checklists: {
    list: page('/checklists'),
    detail: itemPage('/checklists/:id'),
    newTemplate: page('/checklists/templates/new'),
    template: itemPage('/checklists/templates/:id'),
  },

  goals: {
    list: page('/goals'),
    detail: itemPage('/goals/:id'),
  },
  oneOnOnes: {
    list: page('/one-on-ones'),
    detail: itemPage('/one-on-ones/:id'),
  },
  feedback: page('/feedback'),
  skills: page('/skills'),
  reviews: {
    list: page('/reviews'),
    detail: itemPage('/reviews/:id'),
  },

  analytics: page('/analytics'),
  roles: {
    list: page('/roles'),
    new: page('/roles/new'),
    detail: itemPage('/roles/:id'),
  },
  retention: page('/retention'),
  auditLog: page('/audit-log'),
  settings: {
    workspace: page('/settings/workspace'),
  },
};
