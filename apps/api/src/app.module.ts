import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthorizationModule } from './common/auth/authorization.module.js';
import { LifecycleModule } from './common/lifecycle/lifecycle.module.js';
import { OriginGuard } from './common/auth/origin.guard.js';
import { PermissionGuard } from './common/auth/permission.guard.js';
import { LoggerModule } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { requestLogOptions } from './common/logging/request-log.js';
import { APP_CONFIG, AppConfigModule } from './config/config.module.js';
import type { Env } from './config/env.js';
import { ActivityModule } from './infrastructure/activity/activity.module.js';
import { Alerts } from './infrastructure/alerts/alerts.js';
import { AlertsModule } from './infrastructure/alerts/alerts.module.js';
import { MailModule } from './infrastructure/mail/mail.module.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { TenancyModule } from './infrastructure/tenancy/tenancy.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthGuard } from './modules/auth/auth.guard.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AttendanceModule } from './modules/attendance/attendance.module.js';
import { CalendarModule } from './modules/calendar/calendar.module.js';
import { CalendarLinkModule } from './modules/calendar-link/calendar-link.module.js';
import { GoalsModule } from './modules/goals/goals.module.js';
import { RequestsModule } from './modules/requests/requests.module.js';
import { TeamWeekModule } from './modules/team-week/team-week.module.js';
import { ReviewsModule } from './modules/reviews/reviews.module.js';
import { SkillsModule } from './modules/skills/skills.module.js';
import { FeedbackModule } from './modules/feedback/feedback.module.js';
import { OneOnOnesModule } from './modules/one-on-ones/one-on-ones.module.js';
import { ChecklistsModule } from './modules/checklists/checklists.module.js';
import { CompensationModule } from './modules/compensation/compensation.module.js';
import { SchedulesModule } from './modules/schedules/schedules.module.js';
import { BackupModule } from './modules/backup/backup.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { CapacityModule } from './modules/capacity/capacity.module.js';
import { ProjectsModule } from './modules/projects/projects.module.js';
import { TimeModule } from './modules/time/time.module.js';
import { PrivacyModule } from './modules/privacy/privacy.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { WorkspaceModule } from './modules/workspace/workspace.module.js';
import { LeaveModule } from './modules/leave/leave.module.js';
import { OrganizationModule } from './modules/organization/organization.module.js';
import { EmployeesModule } from './modules/employees/employees.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { TenantsModule } from './modules/tenants/tenants.module.js';
import { RolesAdminModule } from './modules/roles/roles-admin.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    AppConfigModule,
    AlertsModule,
    LoggerModule.forRootAsync({
      inject: [APP_CONFIG, Alerts],
      useFactory: (env: Env, alerts: Alerts) => ({
        pinoHttp: requestLogOptions(env, (args, level) => alerts.fromLog(args, level)),
      }),
    }),
    PrismaModule,
    TenancyModule,
    MailModule,
    ActivityModule,
    // Per-route limits are set with @Throttle on the auth endpoints; in memory (one instance).
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    HealthModule,
    RolesModule,
    AuditModule,
    NotificationsModule,
    AuthorizationModule,
    LifecycleModule,
    AuthModule,
    TenantsModule,
    UsersModule,
    RolesAdminModule,
    EmployeesModule,
    OrganizationModule,
    LeaveModule,
    AttendanceModule,
    CalendarModule,
    CalendarLinkModule,
    PrivacyModule,
    DashboardModule,
    WorkspaceModule,
    ProjectsModule,
    TimeModule,
    AiModule,
    SchedulesModule,
    CompensationModule,
    AnalyticsModule,
    CapacityModule,
    GoalsModule,
    OneOnOnesModule,
    FeedbackModule,
    SkillsModule,
    RequestsModule,
    TeamWeekModule,
    ReviewsModule,
    ChecklistsModule,
    BackupModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Order matters: reject foreign-origin writes before doing any authentication work.
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    // After sign-in is checked: does the route's declared permission match the user's grants?
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule {}
