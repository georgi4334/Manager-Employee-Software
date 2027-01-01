import {
  addDays,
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

/** A planned meeting of a series as the caller read it. */
export interface SeriesMeeting {
  id: string;
  seriesId: string;
  seriesDate: Date;
  scheduledAt: Date;
}

/** The series of a meeting, locked; refused when the other person has just moved or cancelled it. */
async function lockFor(tx: TenantTx, meeting: SeriesMeeting): Promise<Series> {
  const series = await lock(tx, meeting.seriesId);
  const fresh = await tx.oneOnOne.findUnique({
    where: { id: meeting.id },
    select: { seriesId: true, status: true, scheduledAt: true },
  });
  if (
    !series ||
    fresh?.seriesId !== series.id ||
    fresh.status !== 'scheduled' ||
    fresh.scheduledAt.getTime() !== meeting.scheduledAt.getTime()
  ) {
    throw conflict('changed', 'The meeting has just been changed');
  }
  return series;
}

/**
 * Planned meetings in order, locked before anybody looks whether they are empty: notes and action items that are being
 * saved right now are waited for, and what comes later finds the meeting gone or cancelled.
 */
async function lockPlanned(tx: TenantTx, where: Prisma.OneOnOneWhereInput): Promise<Planned[]> {
  const found = await tx.oneOnOne.findMany({ where, select: { id: true } });
  if (found.length === 0) return [];
  const ids = found.map((m) => m.id);
  await tx.$queryRaw`SELECT "id" FROM "one_on_one" WHERE "id" = ANY(${ids}::uuid[]) ORDER BY "id" FOR UPDATE`;
  return tx.oneOnOne.findMany({
    where: { AND: [where, { id: { in: ids } }] },
    select: PLANNED,
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
  });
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

/**
 * A new series without meetings yet; a second one that goes on between the same two people is a conflict. One that has
 * nothing planned any more (every meeting was cancelled on its own) could not be ended by anybody, so it ends here.
 */
export async function openSeries(
  tx: TenantTx,
  body: NewSeries,
  today: string,
  now: Date,
): Promise<string> {
  const { managerEmployeeId, employeeId } = body;
  const open = await tx.oneOnOneSeries.findFirst({
    where: { managerEmployeeId, employeeId, endedOn: null },
    select: { id: true },
  });
  if (open) {
    await lock(tx, open.id);
    const planned = await tx.oneOnOne.count({
      where: { seriesId: open.id, status: 'scheduled', scheduledAt: { gt: now } },
    });
    if (planned === 0) {
      await tx.oneOnOneSeries.update({ where: { id: open.id }, data: { endedOn: dateIn(today) } });
    }
  }
  const { id } = await guardUnique(
    () =>
      tx.oneOnOneSeries.create({
        data: {
          managerEmployeeId,
          employeeId,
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

/** What changes for a meeting and all later ones; what is left out stays as the series has it. */
export interface FollowingChange {
  /** The new start of the chosen meeting, and by how many days the dates of the series move. */
  move?: { startsAt: Date; days: number };
  /** A new time of day for the later ones too. */
  time?: string;
  durationMinutes?: number;
}

/**
 * Changes a planned meeting and all later ones: the old series ends the day before, a new one starts there. The later
 * meetings move along by as many days, with their notes; cancelled and held ones only change their series. Only what
 * was changed applies to them: a new time does not pass on the day the chosen one had been moved to on its own.
 */
export async function moveFollowing(
  tx: TenantTx,
  meeting: SeriesMeeting,
  { move, time, durationMinutes }: FollowingChange,
  zone: string,
  now: Date,
): Promise<void> {
  const old = await lockFor(tx, meeting);
  const from = dateOut(meeting.seriesDate);
  const shift = move?.days ?? 0;
  await tx.oneOnOneSeries.update({
    where: { id: old.id },
    data: { endedOn: dateIn(addDays(from, -1)) },
  });
  const next = await tx.oneOnOneSeries.create({
    data: {
      managerEmployeeId: old.managerEmployeeId,
      employeeId: old.employeeId,
      intervalWeeks: old.intervalWeeks,
      startDate: dateIn(addDays(from, shift)),
      startTime: time ?? old.startTime,
      durationMinutes: durationMinutes ?? old.durationMinutes,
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
    const planned = chosen || (row.status === 'scheduled' && row.scheduledAt > now);
    const startsAt = chosen ? move?.startsAt : seriesInstant(date, next.startTime, zone);
    // A later one never lands in the past, where it would count as held: then it stays where it is.
    const moves = planned && move && startsAt && (chosen || startsAt > now);
    await tx.oneOnOne.update({
      where: { id: row.id },
      data: {
        seriesId: next.id,
        seriesDate: dateIn(date),
        ...(planned && durationMinutes ? { durationMinutes } : {}),
        ...(moves
          ? { scheduledAt: startsAt, remindedAt: remindedFromStart(startsAt, zone, now) }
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
export async function endFollowing(tx: TenantTx, meeting: SeriesMeeting, now: Date): Promise<void> {
  const series = await lockFor(tx, meeting);
  await tx.oneOnOneSeries.update({
    where: { id: series.id },
    data: { endedOn: dateIn(addDays(dateOut(meeting.seriesDate), -1)) },
  });
  const ahead = await lockPlanned(tx, {
    seriesId: series.id,
    status: 'scheduled',
    OR: [{ id: meeting.id }, { seriesDate: { gt: meeting.seriesDate }, scheduledAt: { gt: now } }],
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
  const ahead = await lockPlanned(tx, {
    ...pairs,
    status: 'scheduled',
    scheduledAt: { gt: now },
  });
  const next = new Map<string, string>();
  for (const m of ahead) if (m.seriesId && !next.has(m.seriesId)) next.set(m.seriesId, m.id);
  await cancelAll(tx, ahead, (m) => !m.seriesId || next.get(m.seriesId) === m.id);
}

/**
 * The workspace has a new time zone: a series keeps its clock time, so its planned meetings move to the same time there.
 * One that was moved on its own, or held, keeps its instant, like a single meeting (ADR 0043).
 */
export async function keepClockTimes(
  tx: TenantTx,
  { from, to }: { from: string; to: string },
  now: Date,
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "one_on_one_series" ORDER BY "id" FOR UPDATE`;
  const ahead = await tx.oneOnOne.findMany({
    where: { status: 'scheduled', scheduledAt: { gt: now }, seriesId: { not: null } },
    select: {
      id: true,
      scheduledAt: true,
      seriesDate: true,
      series: { select: { startTime: true } },
    },
  });
  // Many series share a day and a time: one statement for each of those, not for each meeting.
  const moves = new Map<number, string[]>();
  for (const { id, scheduledAt, seriesDate, series } of ahead) {
    if (!series || !seriesDate) continue;
    const date = dateOut(seriesDate);
    if (scheduledAt.getTime() !== seriesInstant(date, series.startTime, from).getTime()) continue;
    const at = seriesInstant(date, series.startTime, to).getTime();
    moves.set(at, [...(moves.get(at) ?? []), id]);
  }
  for (const [at, ids] of moves) {
    await tx.oneOnOne.updateMany({
      where: { id: { in: ids } },
      data: { scheduledAt: new Date(at) },
    });
  }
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
