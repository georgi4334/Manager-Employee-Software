import {
  addDays,
  daysBetween,
  oneOnOneDates,
  oneOnOneReminderDue,
  seriesInstant,
  todayIn,
  utcToZoned,
  type OneOnOneInterval,
} from '@intime/contracts';
import { conflict, guardUnique } from '../../common/errors/app-errors.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { dateIn, dateOut } from '../../infrastructure/prisma/db-values.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

// A 1:1 that repeats (docs/adr/0052-one-on-ones-in-the-calendar.md): its meetings are ordinary rows, created ahead of
// time. Whoever changes a series locks its row first, so nobody adds a meeting to one that is just ending.

const SERIES = {
  id: true,
  managerEmployeeId: true,
  employeeId: true,
  intervalWeeks: true,
  startDate: true,
  startTime: true,
  durationMinutes: true,
  endedOn: true,
} satisfies Prisma.OneOnOneSeriesSelect;
type Series = Prisma.OneOnOneSeriesGetPayload<{ select: typeof SERIES }>;

const PLANNED = {
  id: true,
  status: true,
  scheduledAt: true,
  seriesId: true,
  seriesDate: true,
  agenda: true,
  sharedNotes: true,
  privateNotesManager: true,
  privateNotesEmployee: true,
  _count: { select: { actionItems: true } },
} satisfies Prisma.OneOnOneSelect;
type Planned = Prisma.OneOnOneGetPayload<{ select: typeof PLANNED }>;

const isEmpty = (m: Planned): boolean =>
  !m.agenda &&
  !m.sharedNotes &&
  !m.privateNotesManager &&
  !m.privateNotesEmployee &&
  m._count.actionItems === 0;

/** `reminded_at` of a meeting made or moved now: when its reminder would be due already, nobody needs one any more. */
export function remindedFromStart(startsAt: Date, zone: string, now: Date): Date | null {
  return oneOnOneReminderDue({ ...utcToZoned(startsAt, zone), startsAt }, zone, now) ? now : null;
}

async function lock(tx: TenantTx, id: string): Promise<Series | null> {
  await tx.$queryRaw`SELECT "id" FROM "one_on_one_series" WHERE "id" = ${id}::uuid FOR UPDATE`;
  return tx.oneOnOneSeries.findUnique({ where: { id }, select: SERIES });
}

/** The series of a meeting, locked; refused when the other person has just moved or cancelled it. */
async function lockFor(tx: TenantTx, meeting: { id: string; seriesId: string }): Promise<Series> {
  const series = await lock(tx, meeting.seriesId);
  const fresh = await tx.oneOnOne.findUnique({
    where: { id: meeting.id },
    select: { seriesId: true, status: true },
  });
  if (!series || fresh?.seriesId !== series.id || fresh.status !== 'scheduled') {
    throw conflict('changed', 'The meeting has just been changed');
  }
  return series;
}

/** Creates the meetings that are missing up to the horizon; running it again adds nothing. */
async function addMissing(tx: TenantTx, series: Series, zone: string, now: Date): Promise<number> {
  const last = await tx.oneOnOne.aggregate({
    where: { seriesId: series.id },
    _max: { seriesDate: true },
  });
  const dates = oneOnOneDates(
    { startDate: dateOut(series.startDate), intervalWeeks: series.intervalWeeks },
    last._max.seriesDate ? dateOut(last._max.seriesDate) : null,
    todayIn(zone, now),
  );
  const data = dates
    .map((date) => ({
      managerEmployeeId: series.managerEmployeeId,
      employeeId: series.employeeId,
      seriesId: series.id,
      seriesDate: dateIn(date),
      scheduledAt: seriesInstant(date, series.startTime, zone),
      durationMinutes: series.durationMinutes,
    }))
    .filter((meeting) => meeting.scheduledAt > now);
  if (data.length === 0) return 0;
  return (await tx.oneOnOne.createMany({ data, skipDuplicates: true })).count;
}

export interface NewSeries {
  managerEmployeeId: string;
  employeeId: string;
  intervalWeeks: OneOnOneInterval;
  date: string;
  time: string;
  durationMinutes: number;
}

/** A new series without meetings yet; a second one that goes on between the same two people is a conflict. */
export async function openSeries(tx: TenantTx, body: NewSeries): Promise<string> {
  const { id } = await guardUnique(
    () =>
      tx.oneOnOneSeries.create({
        data: {
          managerEmployeeId: body.managerEmployeeId,
          employeeId: body.employeeId,
          intervalWeeks: body.intervalWeeks,
          startDate: dateIn(body.date),
          startTime: body.time,
          durationMinutes: body.durationMinutes,
        },
        select: { id: true },
      }),
    'series',
  );
  return id;
}

/** Adds the meetings after the first one. */
export async function fillSeries(
  tx: TenantTx,
  id: string,
  zone: string,
  now: Date,
): Promise<number> {
  const series = await lock(tx, id);
  return series && !series.endedOn ? addMissing(tx, series, zone, now) : 0;
}

/**
 * Moves a planned meeting and all later ones: the old series ends the day before, a new one starts at the new date. The
 * later meetings move along by as many days, with their notes; cancelled and held ones only change their series.
 */
export async function moveFollowing(
  tx: TenantTx,
  meeting: { id: string; seriesId: string; seriesDate: Date },
  to: { date: string; time: string; startsAt: Date; durationMinutes: number },
  zone: string,
  now: Date,
): Promise<void> {
  const old = await lockFor(tx, meeting);
  const from = dateOut(meeting.seriesDate);
  const shift = daysBetween(from, to.date);
  await tx.oneOnOneSeries.update({
    where: { id: old.id },
    data: { endedOn: dateIn(addDays(from, -1)) },
  });
  const next = await tx.oneOnOneSeries.create({
    data: {
      managerEmployeeId: old.managerEmployeeId,
      employeeId: old.employeeId,
      intervalWeeks: old.intervalWeeks,
      startDate: dateIn(to.date),
      startTime: to.time,
      durationMinutes: to.durationMinutes,
      endedOn: old.endedOn ? dateIn(addDays(dateOut(old.endedOn), shift)) : null,
    },
    select: SERIES,
  });
  const rows = await tx.oneOnOne.findMany({
    where: { seriesId: old.id, seriesDate: { gte: meeting.seriesDate } },
    select: { id: true, status: true, scheduledAt: true, seriesDate: true },
    orderBy: { seriesDate: 'asc' },
  });
  for (const row of rows) {
    const chosen = row.id === meeting.id;
    const date = addDays(dateOut(row.seriesDate!), shift);
    const startsAt = chosen ? to.startsAt : seriesInstant(date, to.time, zone);
    const moves = chosen || (row.status === 'scheduled' && row.scheduledAt > now);
    await tx.oneOnOne.update({
      where: { id: row.id },
      data: {
        seriesId: next.id,
        seriesDate: dateIn(date),
        ...(moves
          ? {
              scheduledAt: startsAt,
              durationMinutes: to.durationMinutes,
              remindedAt: remindedFromStart(startsAt, zone, now),
            }
          : {}),
      },
    });
  }
  if ((await tx.oneOnOne.count({ where: { seriesId: old.id } })) === 0) {
    await tx.oneOnOneSeries.delete({ where: { id: old.id } });
  }
  if (!next.endedOn) await addMissing(tx, next, zone, now);
}

/** Of planned meetings in order: the ones to keep as cancelled, and empty later ones of a series, which disappear. */
async function cancelAll(
  tx: TenantTx,
  meetings: readonly Planned[],
  keep: (m: Planned) => boolean,
): Promise<void> {
  const gone = meetings.filter((m) => !keep(m) && isEmpty(m)).map((m) => m.id);
  const cancelled = meetings.filter((m) => !gone.includes(m.id)).map((m) => m.id);
  await tx.oneOnOne.deleteMany({ where: { id: { in: gone } } });
  await tx.oneOnOne.updateMany({
    where: { id: { in: cancelled } },
    data: { status: 'cancelled' },
  });
}

/** Ends the series with this meeting: it is cancelled, later ones disappear unless somebody wrote something there. */
export async function endFollowing(
  tx: TenantTx,
  meeting: { id: string; seriesId: string; seriesDate: Date },
  now: Date,
): Promise<void> {
  const series = await lockFor(tx, meeting);
  await tx.oneOnOneSeries.update({
    where: { id: series.id },
    data: { endedOn: dateIn(addDays(dateOut(meeting.seriesDate), -1)) },
  });
  const ahead = await tx.oneOnOne.findMany({
    where: {
      seriesId: series.id,
      status: 'scheduled',
      OR: [
        { id: meeting.id },
        { seriesDate: { gt: meeting.seriesDate }, scheduledAt: { gt: now } },
      ],
    },
    select: PLANNED,
  });
  await cancelAll(tx, ahead, (m) => m.id === meeting.id);
}

/** Which two people: one employee with one manager, or everybody somebody has 1:1s with. */
export type Pairs =
  | { employeeId: string; managerEmployeeId?: string | { not: string } }
  | { OR: [{ managerEmployeeId: string }, { employeeId: string }] };

/**
 * Somebody leaves or gets a new manager: their series end and what is still ahead is cancelled. Of each series the next
 * meeting stays as cancelled, later empty ones disappear. Past meetings took place, marked as done or not.
 */
export async function cancelAhead(
  tx: TenantTx,
  pairs: Pairs,
  today: string,
  now: Date,
): Promise<void> {
  const open = await tx.oneOnOneSeries.findMany({
    where: { ...pairs, endedOn: null },
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  for (const series of open) await lock(tx, series.id);
  await tx.oneOnOneSeries.updateMany({
    where: { id: { in: open.map((s) => s.id) } },
    data: { endedOn: dateIn(today) },
  });
  const ahead = await tx.oneOnOne.findMany({
    where: { ...pairs, status: 'scheduled', scheduledAt: { gt: now } },
    select: PLANNED,
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
  });
  const next = new Map<string, string>();
  for (const m of ahead) if (m.seriesId && !next.has(m.seriesId)) next.set(m.seriesId, m.id);
  await cancelAll(tx, ahead, (m) => !m.seriesId || next.get(m.seriesId) === m.id);
}

/**
 * The sweep step: every series that goes on gets the meetings that are missing. One whose people are no longer employee
 * and manager ends here at the latest. Returns how many meetings were added.
 */
export async function continueSeries(tx: TenantTx, zone: string, now: Date): Promise<number> {
  const today = todayIn(zone, now);
  const open = await tx.oneOnOneSeries.findMany({
    where: { endedOn: null },
    select: {
      ...SERIES,
      manager: { select: { status: true } },
      employee: { select: { status: true, managerId: true } },
    },
    orderBy: { id: 'asc' },
  });
  if (open.length === 0) return 0;
  const lasts = await tx.oneOnOne.groupBy({
    by: ['seriesId'],
    where: { seriesId: { in: open.map((s) => s.id) } },
    _max: { seriesDate: true },
  });
  const last = new Map(lasts.map((l) => [l.seriesId, l._max.seriesDate]));
  let added = 0;
  for (const series of open) {
    const { managerEmployeeId, employeeId, manager, employee } = series;
    if (
      manager.status !== 'active' ||
      employee.status !== 'active' ||
      employee.managerId !== managerEmployeeId
    ) {
      await cancelAhead(tx, { employeeId, managerEmployeeId }, today, now);
      continue;
    }
    const known = last.get(series.id);
    const missing = oneOnOneDates(
      { startDate: dateOut(series.startDate), intervalWeeks: series.intervalWeeks },
      known ? dateOut(known) : null,
      today,
    );
    if (missing.length > 0) added += await fillSeries(tx, series.id, zone, now);
  }
  return added;
}
