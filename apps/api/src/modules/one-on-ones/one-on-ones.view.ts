import {
  isActionItemOverdue,
  oneOnOneRepeats,
  oneOnOneStatus,
  utcToZoned,
  type ActionItem,
  type OneOnOneCalendarItem,
  type OneOnOneInterval,
  type OneOnOneStatus,
  type OneOnOneSummary,
} from '@intime/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import { dateOut } from '../../infrastructure/prisma/db-values.js';

// What is read of a 1:1 and how it is shown to one of its two people (docs/adr/0020-one-on-ones.md, 0052).

const NAME = { id: true, firstName: true, lastName: true } as const;
const PERSON = { ...NAME, userId: true } as const;

export const ACTION_ITEM = {
  id: true,
  title: true,
  dueDate: true,
  doneAt: true,
  owner: { select: NAME },
} satisfies Prisma.OneOnOneActionItemSelect;

/** Who, when and how often: all the calendar ever reads. */
export const WHEN = {
  id: true,
  managerEmployeeId: true,
  employeeId: true,
  scheduledAt: true,
  durationMinutes: true,
  status: true,
  seriesId: true,
  seriesDate: true,
  series: { select: { intervalWeeks: true, endedOn: true } },
  manager: { select: PERSON },
  employee: { select: PERSON },
} satisfies Prisma.OneOnOneSelect;
export type WhenRow = Prisma.OneOnOneGetPayload<{ select: typeof WHEN }>;

export const MEETING = {
  ...WHEN,
  agenda: true,
  sharedNotes: true,
  privateNotesManager: true,
  privateNotesEmployee: true,
  actionItems: {
    select: ACTION_ITEM,
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
  },
} satisfies Prisma.OneOnOneSelect;
export type Row = Prisma.OneOnOneGetPayload<{ select: typeof MEETING }>;

export const name = (p: { id: string; firstName: string; lastName: string }) => ({
  id: p.id,
  firstName: p.firstName,
  lastName: p.lastName,
});

/** Who is looking, and where and when. */
export interface View {
  me: string;
  zone: string;
  today: string;
}

export const statusOf = (row: WhenRow, { zone, today }: View): OneOnOneStatus =>
  oneOnOneStatus(row.status as OneOnOneStatus, utcToZoned(row.scheduledAt, zone).date, today);

const repeatWeeks = ({ series, seriesDate }: WhenRow): OneOnOneInterval | null =>
  series &&
  seriesDate &&
  oneOnOneRepeats(
    {
      intervalWeeks: series.intervalWeeks,
      endedOn: series.endedOn && dateOut(series.endedOn),
    },
    dateOut(seriesDate),
  )
    ? (series.intervalWeeks as OneOnOneInterval)
    : null;

export function summaryOf(row: Row, view: View): OneOnOneSummary {
  const isManager = row.managerEmployeeId === view.me;
  const at = utcToZoned(row.scheduledAt, view.zone);
  return {
    id: row.id,
    other: name(isManager ? row.employee : row.manager),
    role: isManager ? 'manager' : 'employee',
    date: at.date,
    time: at.time,
    durationMinutes: row.durationMinutes,
    status: statusOf(row, view),
    repeatWeeks: repeatWeeks(row),
    openActionItems: row.actionItems.filter((i) => !i.doneAt).length,
  };
}

export function calendarItemOf(row: WhenRow, view: View): OneOnOneCalendarItem {
  const start = utcToZoned(row.scheduledAt, view.zone);
  const end = utcToZoned(row.scheduledAt.getTime() + row.durationMinutes * 60_000, view.zone);
  return {
    id: row.id,
    other: name(row.managerEmployeeId === view.me ? row.employee : row.manager),
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    status: statusOf(row, view) === 'done' ? 'done' : 'scheduled',
    repeatWeeks: repeatWeeks(row),
  };
}

export function actionItemOf(
  item: Prisma.OneOnOneActionItemGetPayload<{ select: typeof ACTION_ITEM }>,
  today: string,
): ActionItem {
  const dueDate = item.dueDate ? dateOut(item.dueDate) : null;
  const done = item.doneAt !== null;
  return {
    id: item.id,
    title: item.title,
    owner: name(item.owner),
    dueDate,
    done,
    overdue: isActionItemOverdue({ dueDate, done }, today),
  };
}
