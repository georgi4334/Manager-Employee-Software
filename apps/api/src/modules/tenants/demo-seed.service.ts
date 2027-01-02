import { Injectable } from '@nestjs/common';
import {
  addDays,
  builtInHolidays,
  countLeaveDays,
  eachDay,
  isWeekend,
  todayIn,
  weekStartOf,
  workspaceSlugSchema,
  yearOf,
  zonedToUtc,
  type DateString,
  type HolidayOnDate,
} from '@intime/contracts';
import { AppException } from '../../common/errors/app-exception.js';
import { SystemPrismaService } from '../../infrastructure/prisma/system-prisma.service.js';
import { TenantContext, type TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../infrastructure/tenancy/tenant-db.service.js';
import { staleCheckOut } from './demo-seed.attendance.js';
import { seedDemoChecklists } from './demo-seed.checklists.js';
import { demoSeedRefusal } from './demo-seed.guard.js';
import { seedDemoComments } from './demo-seed.comments.js';
import { seedDemoRequests } from './demo-seed.requests.js';
import { seedDemoTeamWeek } from './demo-seed.team-week.js';
import { seedDemoMeetings } from './demo-seed.meetings.js';

/**
 * Developer tool (command line, never in production): fills a workspace with believable activity so the dashboard
 * charts have something to show. Everything is dated relative to today (the last 12 weeks and the next two), written
 * through TenantDb under the workspace's RLS, and skipped where something already exists, so a second run adds
 * nothing twice. It does not notify or audit: these are made-up records, not actions of anybody.
 */

const dateIn = (value: string): Date => new Date(`${value}T00:00:00Z`);
const dateOut = (value: Date): DateString => value.toISOString().slice(0, 10);

/** A small deterministic random source, so every run on the same day builds the same data. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable number for a text (FNV-1a), to seed per-item randomness. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Past leave (offsets from today in calendar days), then leave in the next two weeks. */
const LEAVE_PLAN: { person: number; from: number; length: number; type: string }[] = [
  { person: 0, from: -78, length: 5, type: 'annual' },
  { person: 1, from: -71, length: 2, type: 'sick' },
  { person: 2, from: -64, length: 12, type: 'annual' },
  { person: 3, from: -58, length: 1, type: 'sick' },
  { person: 4, from: -52, length: 4, type: 'annual' },
  { person: 5, from: -46, length: 3, type: 'unpaid' },
  { person: 6, from: -40, length: 10, type: 'parental' },
  { person: 7, from: -33, length: 3, type: 'sick' },
  { person: 8, from: -27, length: 5, type: 'annual' },
  { person: 9, from: -20, length: 2, type: 'annual' },
  { person: 0, from: -15, length: 2, type: 'sick' },
  { person: 3, from: -12, length: 5, type: 'annual' },
  { person: 1, from: -6, length: 1, type: 'annual' },
  { person: 4, from: 0, length: 2, type: 'sick' },
  { person: 2, from: 2, length: 9, type: 'annual' },
  { person: 5, from: 3, length: 4, type: 'annual' },
  { person: 7, from: 6, length: 5, type: 'annual' },
  { person: 9, from: 1, length: 3, type: 'unpaid' },
];

/** Budget share each active project reaches, by its code in alphabetical order (some ok, one near, one over). */
const BUDGET_TARGETS = [0.25, 0.7, 1.1, 0.85, 0.5];

const TASK_TITLES = [
  'Set up the staging environment',
  'Write the API contract for orders',
  'Design the onboarding screens',
  'Fix the login timeout on Safari',
  'Add search to the product list',
  'Migrate images to the CDN',
  'Load test the checkout',
  'Review accessibility of forms',
  'Document the deployment steps',
  'Add monitoring alerts',
];
const TASK_STATUSES = [
  'done',
  'done',
  'in_progress',
  'todo',
  'review',
  'todo',
  'done',
  'in_progress',
  'todo',
  'done',
];

export interface DemoSeedResult {
  attendance: number;
  attendanceClosed: number;
  timeEntries: number;
  timesheets: number;
  leaveRequests: number;
  tasks: number;
  taskActivity: number;
  goals: number;
  reviews: number;
  assignments: number;
  checklistTemplates: number;
  checklists: number;
  oneOnOnes: number;
  requests: number;
  usualWeeks: number;
}

@Injectable()
export class DemoSeedService {
  constructor(
    private readonly system: SystemPrismaService,
    private readonly context: TenantContext,
    private readonly db: TenantDb,
  ) {}

  async seed(workspace: string, options: { allowRemote?: boolean } = {}): Promise<DemoSeedResult> {
    const refusal = demoSeedRefusal(process.env, options.allowRemote);
    if (refusal) {
      throw new AppException('FORBIDDEN', {
        message:
          refusal === 'not_development'
            ? 'Demo data needs NODE_ENV=development (set explicitly); it is never written in production'
            : 'Demo data is only written to a local database; pass --allow-remote if this really is a test database',
        params: { reason: refusal },
      });
    }
    const slug = workspaceSlugSchema.safeParse(workspace);
    if (!slug.success)
      throw new AppException('VALIDATION_FAILED', { message: 'Invalid workspace' });
    const tenant = await this.system.tenant.findUnique({
      where: { slug: slug.data },
      select: { id: true, defaultTimezone: true },
    });
    if (!tenant) throw new AppException('NOT_FOUND', { message: 'Workspace not found' });

    const zone = tenant.defaultTimezone;
    return this.context.run(tenant.id, () =>
      this.db.tx((tx) => this.fill(tx, zone), { timeout: 180_000 }),
    );
  }

  private async fill(tx: TenantTx, zone: string): Promise<DemoSeedResult> {
    const today = todayIn(zone);
    const thisWeek = weekStartOf(today);
    // 13 weeks, so the dashboard's 12-week analytics period (which starts mid-week) is covered in full
    const from = addDays(thisWeek, -7 * 12);
    const days = eachDay(from, today);
    const rand = random(Number(today.replaceAll('-', '')));
    const result: DemoSeedResult = {
      attendance: 0,
      attendanceClosed: 0,
      timeEntries: 0,
      timesheets: 0,
      leaveRequests: 0,
      tasks: 0,
      taskActivity: 0,
      goals: 0,
      reviews: 0,
      assignments: 0,
      checklistTemplates: 0,
      checklists: 0,
      oneOnOnes: 0,
      requests: 0,
      usualWeeks: 0,
    };

    const people = await tx.employee.findMany({
      where: { status: 'active' },
      select: { id: true, managerId: true, country: true, hireDate: true, userId: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    if (people.length === 0) return result;
    const admin = (
      await tx.employee.findFirst({
        where: { status: 'active', managerId: null, userId: { not: null } },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      })
    )?.id;
    const others = people.filter((p) => p.id !== admin);
    const approverOf = (p: { id: string; managerId: string | null }) =>
      p.managerId ?? (admin && admin !== p.id ? admin : null);

    // Holidays per country: built-in ones plus the workspace's own days.
    const custom = await tx.holiday.findMany({ select: { date: true, isHalfDay: true } });
    const holidayCache = new Map<string, Map<DateString, HolidayOnDate>>();
    const holidaysFor = (country: string | null) => {
      const key = country ?? '';
      let map = holidayCache.get(key);
      if (!map) {
        map = new Map();
        for (const year of new Set([yearOf(from), yearOf(addDays(today, 30))])) {
          for (const h of builtInHolidays(country, year)) map.set(h.date, { halfDay: false });
        }
        for (const h of custom) map.set(dateOut(h.date), { halfDay: h.isHalfDay });
        holidayCache.set(key, map);
      }
      return map;
    };
    const isWorkday = (country: string | null, date: DateString) =>
      !isWeekend(date) && holidaysFor(country).get(date)?.halfDay !== false;

    /* ---------- leave ---------- */
    const types = new Map(
      (
        await tx.leaveType.findMany({
          where: { key: { not: null } },
          select: { id: true, key: true },
        })
      ).map((t) => [t.key!, t.id]),
    );
    const leave = await tx.leaveRequest.findMany({
      where: { status: { in: ['pending', 'approved'] } },
      select: { employeeId: true, startDate: true, endDate: true },
    });
    const ranges = leave.map((l) => ({
      employeeId: l.employeeId,
      start: dateOut(l.startDate),
      end: dateOut(l.endDate),
    }));
    for (const plan of LEAVE_PLAN) {
      const person = others[plan.person % Math.max(others.length, 1)];
      const typeId = types.get(plan.type);
      const approver = person && approverOf(person);
      if (!person || !typeId || !approver) continue;
      const start = addDays(today, plan.from);
      const end = addDays(start, plan.length - 1);
      if (ranges.some((r) => r.employeeId === person.id && r.start <= end && r.end >= start))
        continue;
      const counted = countLeaveDays({
        start,
        end,
        halfDayStart: false,
        halfDayEnd: false,
        holidays: holidaysFor(person.country),
      });
      if (!counted.ok || counted.total === 0) continue;
      const decidedAt = zonedToUtc(addDays(start, -3), '10:00', zone) ?? new Date();
      const request = await tx.leaveRequest.create({
        data: {
          employeeId: person.id,
          leaveTypeId: typeId,
          startDate: dateIn(start),
          endDate: dateIn(end),
          days: counted.total,
          status: 'approved',
          decidedAt,
        },
        select: { id: true },
      });
      await tx.leaveRequestDay.createMany({
        data: counted.days.map((d) => ({
          requestId: request.id,
          day: dateIn(d.date),
          fraction: d.fraction,
        })),
      });
      await tx.leaveApproval.create({
        data: {
          requestId: request.id,
          approverEmployeeId: approver,
          decision: 'approved',
          decidedAt,
        },
      });
      ranges.push({ employeeId: person.id, start, end });
      result.leaveRequests++;
    }
    const onLeave = (employeeId: string, date: DateString) =>
      ranges.some((r) => r.employeeId === employeeId && r.start <= date && r.end >= date);

    /* ---------- assignments: the administrator works on projects too, one person is over-booked ---------- */
    const projects = await tx.project.findMany({
      where: { status: { in: ['planned', 'active'] } },
      select: {
        id: true,
        code: true,
        isBillable: true,
        budgetHours: true,
        startDate: true,
        endDate: true,
        taskSeq: true,
      },
      orderBy: { code: 'asc' },
    });
    const assignments = await tx.projectAssignment.findMany({
      select: {
        projectId: true,
        employeeId: true,
        allocationPct: true,
        fromDate: true,
        toDate: true,
      },
    });
    const addAssignment = async (
      projectId: string,
      employeeId: string,
      pct: number,
      start: DateString,
    ) => {
      if (assignments.some((a) => a.projectId === projectId && a.employeeId === employeeId)) return;
      const row = await tx.projectAssignment.create({
        data: { projectId, employeeId, allocationPct: pct, fromDate: dateIn(start) },
        select: {
          projectId: true,
          employeeId: true,
          allocationPct: true,
          fromDate: true,
          toDate: true,
        },
      });
      assignments.push(row);
      result.assignments++;
    };
    const longRunning = projects.filter(
      (p) => !p.endDate || dateOut(p.endDate) > addDays(today, 30),
    );
    if (admin) {
      for (const [i, project] of longRunning.slice(0, 2).entries()) {
        await addAssignment(project.id, admin, i === 0 ? 30 : 20, from);
      }
    }
    // the most-booked person who still has a long-running project free gets 30 % more: an over-booked row
    const booked = others
      .map((p) => ({
        id: p.id,
        pct: assignments
          .filter((a) => a.employeeId === p.id && !a.toDate)
          .reduce((s, a) => s + a.allocationPct, 0),
        free: longRunning.find(
          (project) =>
            !assignments.some((a) => a.projectId === project.id && a.employeeId === p.id),
        ),
      }))
      .filter((p) => p.pct >= 80 && p.free)
      .sort((a, b) => b.pct - a.pct)[0];
    const overBooked = others.some(
      (p) =>
        assignments
          .filter((a) => a.employeeId === p.id && !a.toDate)
          .reduce((sum, a) => sum + a.allocationPct, 0) > 100,
    );
    if (booked?.free && !overBooked)
      await addAssignment(booked.free.id, booked.id, 30, addDays(thisWeek, -7));

    /* ---------- attendance: every workday, office/remote/field by person ---------- */
    // a run before the end of a day left that day's records open; close them, or today's open record would be a
    // second open one for the person (attendance_record_one_open)
    const stale = await tx.attendanceRecord.findMany({
      where: { checkOutAt: null, workDate: { lt: dateIn(today) } },
      select: { id: true, checkInAt: true, workDate: true },
    });
    for (const record of stale)
      await tx.attendanceRecord.update({
        where: { id: record.id },
        data: { checkOutAt: staleCheckOut(record.checkInAt, dateOut(record.workDate), zone) },
      });
    result.attendanceClosed = stale.length;

    const attended = new Set(
      (
        await tx.attendanceRecord.findMany({
          where: { workDate: { gte: dateIn(from) } },
          select: { employeeId: true, workDate: true },
        })
      ).map((r) => `${r.employeeId}|${dateOut(r.workDate)}`),
    );
    const present = new Set<string>();
    const now = new Date();
    const records: {
      employeeId: string;
      workDate: Date;
      checkInAt: Date;
      checkOutAt: Date | null;
      mode: string;
      source: string;
    }[] = [];
    people.forEach((person, index) => {
      const remoteShare = [0.2, 0.5, 0.35, 0.7, 0.1, 0.45][index % 6]!;
      for (const date of days) {
        if (!isWorkday(person.country, date) || onLeave(person.id, date)) continue;
        if (person.hireDate && dateOut(person.hireDate) > date) continue;
        const key = `${person.id}|${date}`;
        if (attended.has(key)) {
          present.add(key);
          continue;
        }
        // a free day now and then, fixed per person and date so a later run does not fill it in
        if (random(hash(key))() < 0.05) continue;
        const start = 7 * 60 + 45 + Math.floor(rand() * 20) * 5;
        const checkInAt = zonedToUtc(date, hhmm(start), zone);
        if (!checkInAt || checkInAt > now) continue;
        const length = 7 * 60 + 30 + Math.floor(rand() * 21) * 5;
        const out = zonedToUtc(date, hhmm(Math.min(start + length, 23 * 60)), zone);
        const r = rand();
        records.push({
          employeeId: person.id,
          workDate: dateIn(date),
          checkInAt,
          // today's records are still open when the day is not over yet
          checkOutAt: out && out <= now ? out : null,
          mode: r < remoteShare ? 'remote' : r < remoteShare + 0.08 ? 'field' : 'office',
          source: 'clock',
        });
        present.add(key);
      }
    });
    if (records.length)
      result.attendance = (await tx.attendanceRecord.createMany({ data: records })).count;

    /* ---------- time entries: staffed people log their days, budgets reach a mix of levels ---------- */
    const logged = await tx.timeEntry.groupBy({
      by: ['projectId'],
      where: { minutes: { not: null } },
      _sum: { minutes: true },
    });
    const loggedBy = new Map(logged.map((l) => [l.projectId, l._sum.minutes ?? 0]));
    const busyDays = new Set(
      (
        await tx.timeEntry.findMany({
          where: { workDate: { gte: dateIn(from) } },
          select: { employeeId: true, workDate: true },
        })
      ).map((e) => `${e.employeeId}|${dateOut(e.workDate)}`),
    );
    const byId = new Map(projects.map((p) => [p.id, p]));
    const drafts: { employeeId: string; projectId: string; date: DateString; raw: number }[] = [];
    for (const person of people) {
      for (const date of days) {
        const key = `${person.id}|${date}`;
        if (!present.has(key) || busyDays.has(key)) continue;
        for (const a of assignments) {
          if (a.employeeId !== person.id) continue;
          const project = byId.get(a.projectId);
          if (!project) continue;
          if (dateOut(a.fromDate) > date || (a.toDate && dateOut(a.toDate) < date)) continue;
          if (
            dateOut(project.startDate) > date ||
            (project.endDate && dateOut(project.endDate) < date)
          )
            continue;
          drafts.push({
            employeeId: person.id,
            projectId: project.id,
            date,
            raw: (a.allocationPct / 100) * 450 * (0.7 + rand() * 0.6),
          });
        }
      }
    }
    const scale = new Map<string, number>();
    projects.forEach((project, i) => {
      const raw = drafts.filter((d) => d.projectId === project.id).reduce((s, d) => s + d.raw, 0);
      if (!project.budgetHours || raw === 0) return scale.set(project.id, 0.8);
      const target = Number(project.budgetHours) * 60 * BUDGET_TARGETS[i % BUDGET_TARGETS.length]!;
      const missing = Math.max(0, target - (loggedBy.get(project.id) ?? 0));
      // a floor, so days filled on a later run (a new week) still get hours once the budget target is reached
      scale.set(project.id, Math.min(2.5, Math.max(0.4, missing / raw)));
    });
    const entries = drafts.flatMap((d) => {
      const minutes = Math.round((d.raw * (scale.get(d.projectId) ?? 0.8)) / 15) * 15;
      return minutes >= 15
        ? [
            {
              employeeId: d.employeeId,
              projectId: d.projectId,
              workDate: dateIn(d.date),
              minutes: Math.min(minutes, 600),
              isBillable: byId.get(d.projectId)!.isBillable && rand() > 0.12,
              source: 'manual',
            },
          ]
        : [];
    });
    if (entries.length)
      result.timeEntries = (await tx.timeEntry.createMany({ data: entries })).count;

    /* ---------- timesheets: older weeks approved, last week waiting ---------- */
    const sheets = new Set(
      (await tx.timesheet.findMany({ select: { employeeId: true, weekStart: true } })).map(
        (s) => `${s.employeeId}|${dateOut(s.weekStart)}`,
      ),
    );
    const lastWeek = addDays(thisWeek, -7);
    const weeks = new Set(
      entries.map((e) => `${e.employeeId}|${weekStartOf(dateOut(e.workDate))}`),
    );
    for (const key of weeks) {
      const [employeeId, week] = key.split('|') as [string, DateString];
      if (week >= thisWeek || sheets.has(key)) continue;
      const person = people.find((p) => p.id === employeeId)!;
      const approver = approverOf(person);
      const approve = week < lastWeek && approver;
      await tx.timesheet.create({
        data: {
          employeeId,
          weekStart: dateIn(week),
          status: approve ? 'approved' : 'submitted',
          submittedAt: zonedToUtc(addDays(week, 4), '17:00', zone) ?? now,
          decidedByEmployeeId: approve ? approver : null,
          decidedAt: approve ? (zonedToUtc(addDays(week, 7), '10:00', zone) ?? now) : null,
        },
      });
      result.timesheets++;
    }

    /* ---------- tasks: a spread over the board ---------- */
    for (const project of projects) {
      const staff = assignments.filter((a) => a.projectId === project.id).map((a) => a.employeeId);
      if (staff.length === 0) continue;
      const existing = new Set(
        (await tx.task.findMany({ where: { projectId: project.id }, select: { title: true } })).map(
          (t) => t.title,
        ),
      );
      let number = project.taskSeq;
      const offset = projects.indexOf(project) * 3;
      for (let i = 0; i < 6; i++) {
        const title = TASK_TITLES[(offset + i) % TASK_TITLES.length]!;
        if (existing.has(title)) continue;
        const status = TASK_STATUSES[(offset + i) % TASK_STATUSES.length]!;
        number++;
        await tx.task.create({
          data: {
            projectId: project.id,
            number,
            title,
            status,
            priority: i % 3 === 0 ? 'high' : 'normal',
            assigneeEmployeeId: staff[i % staff.length]!,
            estimateHours: 4 + (i % 4) * 4,
            dueDate: dateIn(addDays(today, -10 + i * 6)),
            doneOn: status === 'done' ? dateIn(addDays(today, -20 + i * 3)) : null,
          },
        });
        result.tasks++;
      }
      if (number !== project.taskSeq) {
        await tx.project.update({ where: { id: project.id }, data: { taskSeq: number } });
      }
    }

    /* ---------- goals: every status, some overdue ---------- */
    const titles = new Set(
      (await tx.goal.findMany({ select: { title: true } })).map((g) => g.title),
    );
    const team = await tx.team.findFirst({
      where: { leadEmployeeId: { not: null } },
      select: { id: true, leadEmployeeId: true },
    });
    const owner = (i: number) => others[i % Math.max(others.length, 1)]?.id;
    const goals: {
      title: string;
      scope: string;
      status: string;
      ownerEmployeeId: string | undefined;
      teamId?: string;
      due: number;
      progressPct: number;
    }[] = [
      {
        title: 'Open the Sofia office',
        scope: 'company',
        status: 'done',
        ownerEmployeeId: admin,
        due: -20,
        progressPct: 100,
      },
      {
        title: 'Reach 90 % customer satisfaction',
        scope: 'company',
        status: 'active',
        ownerEmployeeId: admin,
        due: -5,
        progressPct: 70,
      },
      {
        title: 'Finish the cloud certification',
        scope: 'personal',
        status: 'done',
        ownerEmployeeId: owner(3),
        due: -30,
        progressPct: 100,
      },
      {
        title: 'Mentor a junior developer',
        scope: 'personal',
        status: 'draft',
        ownerEmployeeId: owner(6),
        due: 60,
        progressPct: 0,
      },
      {
        title: 'Write the platform runbook',
        scope: 'personal',
        status: 'active',
        ownerEmployeeId: owner(4),
        due: -8,
        progressPct: 40,
      },
      {
        title: 'Raise test coverage to 80 %',
        scope: 'personal',
        status: 'done',
        ownerEmployeeId: owner(7),
        due: -12,
        progressPct: 100,
      },
      {
        title: 'Learn the new design system',
        scope: 'personal',
        status: 'draft',
        ownerEmployeeId: owner(1),
        due: 45,
        progressPct: 0,
      },
      ...(team?.leadEmployeeId
        ? [
            {
              title: 'Cut release time to one day',
              scope: 'team',
              status: 'cancelled',
              ownerEmployeeId: team.leadEmployeeId,
              teamId: team.id,
              due: 30,
              progressPct: 20,
            },
          ]
        : []),
    ];
    for (const goal of goals) {
      if (!goal.ownerEmployeeId || titles.has(goal.title)) continue;
      await tx.goal.create({
        data: {
          title: goal.title,
          scope: goal.scope,
          status: goal.status,
          ownerEmployeeId: goal.ownerEmployeeId,
          teamId: goal.teamId ?? null,
          dueDate: dateIn(addDays(today, goal.due)),
          progressPct: goal.progressPct,
        },
      });
      result.goals++;
    }

    /* ---------- reviews of the open cycle: most self parts in, some manager parts ---------- */
    const cycle = await tx.reviewCycle.findFirst({
      where: { status: 'open' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, competencies: { select: { id: true } } },
    });
    if (cycle && cycle.competencies.length) {
      const reviews = await tx.review.findMany({
        where: { cycleId: cycle.id, selfSubmittedAt: null },
        select: { id: true, employeeId: true },
        orderBy: { createdAt: 'asc' },
      });
      for (const review of reviews) {
        // chosen by the person, not by list position, so a second run leaves the same people out
        const i = people.findIndex((p) => p.id === review.employeeId);
        if (i % 4 === 3) continue;
        const score = () => 3 + Math.floor(rand() * 3);
        await tx.reviewRating.createMany({
          data: cycle.competencies.map((c) => ({
            reviewId: review.id,
            competencyId: c.id,
            part: 'self',
            score: score(),
          })),
          skipDuplicates: true,
        });
        const manager = people.find((p) => p.id === review.employeeId)?.managerId;
        const withManager = Boolean(manager) && i % 2 === 0;
        if (withManager) {
          await tx.reviewRating.createMany({
            data: cycle.competencies.map((c) => ({
              reviewId: review.id,
              competencyId: c.id,
              part: 'manager',
              score: score(),
            })),
            skipDuplicates: true,
          });
        }
        await tx.review.update({
          where: { id: review.id },
          data: {
            selfSummary: 'A good half year: delivered my projects and learned a lot.',
            selfSubmittedAt: now,
            ...(withManager
              ? {
                  managerSummary: 'Reliable, helpful to the team, ready for more responsibility.',
                  overallRating: score(),
                  managerSubmittedAt: now,
                  managerAuthorId: manager,
                }
              : {}),
          },
        });
        result.reviews++;
      }
    }

    const checklists = await seedDemoChecklists(tx, { today, zone, people, admin });
    result.checklistTemplates = checklists.templates;
    result.checklists = checklists.checklists;
    result.taskActivity = await seedDemoComments(tx, now);
    result.oneOnOnes = await seedDemoMeetings(tx, { today, zone, people, admin });
    result.requests = await seedDemoRequests(tx, { people, admin }, now);
    const tenantId = this.context.requireTenantId();
    result.usualWeeks = await seedDemoTeamWeek(tx, { tenantId, people, today });

    return result;
  }
}
