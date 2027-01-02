import 'i18next';
import type analytics from '@/i18n/locales/en/analytics.json';
import type assistant from '@/i18n/locales/en/assistant.json';
import type attendance from '@/i18n/locales/en/attendance.json';
import type audit from '@/i18n/locales/en/audit.json';
import type auth from '@/i18n/locales/en/auth.json';
import type calendar from '@/i18n/locales/en/calendar.json';
import type capacity from '@/i18n/locales/en/capacity.json';
import type checklists from '@/i18n/locales/en/checklists.json';
import type common from '@/i18n/locales/en/common.json';
import type dashboard from '@/i18n/locales/en/dashboard.json';
import type employees from '@/i18n/locales/en/employees.json';
import type errors from '@/i18n/locales/en/errors.json';
import type feedback from '@/i18n/locales/en/feedback.json';
import type goals from '@/i18n/locales/en/goals.json';
import type inbox from '@/i18n/locales/en/inbox.json';
import type leave from '@/i18n/locales/en/leave.json';
import type meetings from '@/i18n/locales/en/meetings.json';
import type nav from '@/i18n/locales/en/nav.json';
import type notifications from '@/i18n/locales/en/notifications.json';
import type organization from '@/i18n/locales/en/organization.json';
import type palette from '@/i18n/locales/en/palette.json';
import type privacy from '@/i18n/locales/en/privacy.json';
import type projects from '@/i18n/locales/en/projects.json';
import type requests from '@/i18n/locales/en/requests.json';
import type reviews from '@/i18n/locales/en/reviews.json';
import type roles from '@/i18n/locales/en/roles.json';
import type settings from '@/i18n/locales/en/settings.json';
import type skills from '@/i18n/locales/en/skills.json';
import type tasks from '@/i18n/locales/en/tasks.json';
import type time from '@/i18n/locales/en/time.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: {
      common: typeof common;
      nav: typeof nav;
      dashboard: typeof dashboard;
      errors: typeof errors;
      auth: typeof auth;
      notifications: typeof notifications;
      employees: typeof employees;
      organization: typeof organization;
      leave: typeof leave;
      attendance: typeof attendance;
      calendar: typeof calendar;
      privacy: typeof privacy;
      projects: typeof projects;
      tasks: typeof tasks;
      time: typeof time;
      analytics: typeof analytics;
      assistant: typeof assistant;
      capacity: typeof capacity;
      goals: typeof goals;
      meetings: typeof meetings;
      feedback: typeof feedback;
      skills: typeof skills;
      reviews: typeof reviews;
      roles: typeof roles;
      inbox: typeof inbox;
      palette: typeof palette;
      checklists: typeof checklists;
      audit: typeof audit;
      settings: typeof settings;
      requests: typeof requests;
    };
  }
}
