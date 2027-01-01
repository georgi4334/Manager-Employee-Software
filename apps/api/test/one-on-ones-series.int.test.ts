import {
  ONE_ON_ONE_AHEAD_DAYS,
  addDays,
  findTimeResponseSchema,
  isWeekend,
  oneOnOneListSchema,
  oneOnOneReminderDate,
  personalDataExportSchema,
  zonedToUtc,
} from '@intime/contracts';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../src/generated/prisma/client.js';
import { dateOut } from '../src/infrastructure/prisma/db-values.js';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import { SweepRegistry } from '../src/modules/notifications/sweep.js';
import { testDbUrls } from './db-urls.js';
import { UNKNOWN, errorBody, type Member } from './support/http-workspace.js';
import {
  ZONE,
  acme,
  api,
  app,
  assign,
  calendarOf,
  changes,
  create,
  dan,
  deactivate,
  eve,
  globex,
  gus,
  hr,
  ids,
  item,
  lastItem,
  listOf,
  made,
  mia,
  onboard,
  open,
  patch,
  read,
  report,
  ron,
  setUpOneOnOnes,
  soon,
  system,
  today,
  workspace,
} from './support/one-on-ones-workspace.js';

/** The next day from `from` on that is no weekend. */
const workday = (from: string): string => {
  let day = from;
  while (isWeekend(day)) day = addDays(day, 1);
  return day;
};
const sweep = (now = new Date()) => app.get(RemindersService).run(now);
const seriesOf = (employeeId: string) =>
  system.oneOnOneSeries.findMany({ where: { employeeId }, orderBy: { startDate: 'asc' } });
const rowsOf = (employeeId: string) =>
  system.oneOnOne.findMany({ where: { employeeId }, orderBy: [{ scheduledAt: 'asc' }] });
const weekly = async (who: Member, body: object = {}) => made(who, { repeatWeeks: 1, ...body });
/** Date, start and end of a meeting in the calendar of `who`. */
const whenOf = async (who: Member, id: string) => {
  const found = (await calendarOf(who)).find((i) => i.id === id);
  return found && [found.startDate, found.startTime, found.endTime];
};

describe.skipIf(!testDbUrls())('1:1 meetings that repeat, in the calendar (real database)', () => {
  setUpOneOnOnes();
  // Some tests sweep months ahead, where the other steps would end everybody's sign-in.
  beforeAll(() => {
    const registry = app.get(SweepRegistry);
    const steps = registry.list().filter((step) => step.name.startsWith('meeting'));
    expect(steps.map((step) => step.name)).toEqual(['meetingSeries', 'meetings']);
    vi.spyOn(registry, 'list').mockReturnValue(steps);
    vi.spyOn(registry, 'listJobs').mockReturnValue([]);
  });

  // ---------------------------------------------------------------------------------------------
  describe('a series', () => {
    it.each([1, 2, 4] as const)(
      'creates the meetings of 12 weeks, every %i weeks',
      async (weeks) => {
        const who = await report(`every${weeks}`);
        const first = await made(who, { repeatWeeks: weeks, agenda: 'First talk' });
        expect(first).toMatchObject({ date: soon, time: '10:00', repeatWeeks: weeks });
        const items = await calendarOf(who, today, addDays(today, 92));
        const dates: string[] = [];
        for (
          let day = soon;
          day <= addDays(today, ONE_ON_ONE_AHEAD_DAYS);
          day = addDays(day, 7 * weeks)
        ) {
          dates.push(day);
        }
        expect(items.map((i) => i.startDate)).toEqual(dates);
        expect(new Set(items.map((i) => `${i.startTime}-${i.endTime}`))).toEqual(
          new Set(['10:00-10:30']), // the same clock time over a change of the clocks
        );
        expect(items.every((i) => i.repeatWeeks === weeks)).toBe(true);
        // the agenda belongs to the first meeting, and the other person is told once
        expect((await read(who, items[1]!.id)).agenda).toBeNull();
        const told = await system.outboxEvent.count({
          where: {
            type: 'one_on_one.changed',
            params: { path: ['meetingId'], equals: first.id },
          },
        });
        expect(told).toBe(1);
        const later = await system.outboxEvent.count({
          where: {
            type: 'one_on_one.changed',
            params: { path: ['meetingId'], equals: items[1]!.id },
          },
        });
        expect(later).toBe(0);
      },
    );

    it('is filled up by the sweep, once, and never in the past', async () => {
      const who = await report('filled');
      await weekly(who);
      const before = (await rowsOf(who.employeeId)).length;
      await sweep();
      expect(await rowsOf(who.employeeId)).toHaveLength(before);
      const inTwoWeeks = new Date(Date.now() + 14 * 86_400_000);
      await sweep(inTwoWeeks);
      await sweep(inTwoWeeks);
      const after = await rowsOf(who.employeeId);
      expect(after).toHaveLength(before + 2);
      // half a year without a sweep: what was missed is not created
      const later = new Date(Date.now() + 182 * 86_400_000);
      await sweep(later);
      const added = (await rowsOf(who.employeeId)).slice(after.length);
      expect(added.length).toBeGreaterThan(10);
      expect(added.every((m) => m.scheduledAt > later)).toBe(true);
    });

    it('exists once per two people, whoever asks, until it ends', async () => {
      const who = await report('once');
      const first = await weekly(who);
      for (const res of [
        await create(who, { repeatWeeks: 2 }),
        await create(mia, { repeatWeeks: 4, employeeId: who.employeeId }),
      ]) {
        expect([res.status, errorBody(res).code, errorBody(res).params?.field]).toEqual([
          409,
          'CONFLICT',
          'series',
        ]);
      }
      const rows = (await rowsOf(who.employeeId)).length;
      expect((await made(who, { date: addDays(soon, 1) })).repeatWeeks).toBeNull(); // a single one is fine
      expect(await rowsOf(who.employeeId)).toHaveLength(rows + 1);
      await patch(mia, first.id, { status: 'cancelled' }, 'following');
      expect((await made(who, { repeatWeeks: 2 })).repeatWeeks).toBe(2);
    });

    it('makes room for a new one when every meeting was cancelled on its own', async () => {
      const who = await report('emptied');
      await weekly(who, { repeatWeeks: 4 });
      const planned = await calendarOf(who);
      for (const { id } of planned.slice(1)) await patch(who, id, { status: 'cancelled' });
      // one is still planned, so the series can be ended and stands in the way
      const res = await create(mia, { repeatWeeks: 2, employeeId: who.employeeId });
      expect([res.status, errorBody(res).params?.field]).toEqual([409, 'series']);
      await patch(who, planned[0]!.id, { status: 'cancelled' });
      await made(mia, { repeatWeeks: 2, employeeId: who.employeeId });
      const series = await seriesOf(who.employeeId);
      expect(series.filter((s) => s.endedOn === null).map((s) => s.intervalWeeks)).toEqual([2]);
      expect(series).toHaveLength(2);
      const count = (await calendarOf(who)).length;
      await sweep();
      expect(await calendarOf(who)).toHaveLength(count); // the old one adds nothing any more
    });

    it.each([
      ['every 3 weeks', { repeatWeeks: 3 }],
      ['every 0 weeks', { repeatWeeks: 0 }],
      ['text', { repeatWeeks: 'weekly' }],
      ['nothing', { repeatWeeks: null }],
    ])('refuses to repeat %s', async (_label, body) => {
      const res = await create(eve, body);
      expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
    });

    it('needs the same rights as a single meeting', async () => {
      expect((await create(gus, { repeatWeeks: 1 })).status).toBe(400); // no manager
      expect((await create(ron, { repeatWeeks: 1, employeeId: dan.employeeId })).status).toBe(403);
      expect((await create(hr, { repeatWeeks: 1, employeeId: dan.employeeId })).status).toBe(403);
      expect(await seriesOf(gus.employeeId)).toEqual([]);
    });

    it('shows only its next meeting under upcoming, and every held one under past', async () => {
      const who = await report('listed');
      const first = await weekly(who);
      const single = await made(who, { date: addDays(soon, 1) });
      expect(await ids(who, { status: 'upcoming' })).toEqual([first.id, single.id]);
      expect((await listOf(who, { status: 'upcoming' })).total).toBe(2);
      await patch(who, first.id, { status: 'done' });
      const next = (await calendarOf(who)).find((i) => i.startDate === addDays(soon, 7))!;
      expect(await ids(who, { status: 'upcoming' })).toEqual([single.id, next.id]);
      expect(await ids(who, { status: 'past' })).toEqual([first.id]);
      expect(await ids(who, { status: 'all' })).toEqual([next.id, single.id, first.id]);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('only this one, or this and all later ones', () => {
    it('moves a single meeting and leaves the others where they are', async () => {
      const who = await report('moveone');
      await weekly(who);
      const before = await calendarOf(who);
      const second = before[1]!;
      const to = addDays(second.startDate, 1);
      const res = await patch(who, second.id, { date: to, time: '15:00' });
      expect(res.status).toBe(200);
      const after = await calendarOf(who);
      expect(after.filter((i) => i.startTime === '15:00').map((i) => i.startDate)).toEqual([to]);
      expect(after).toHaveLength(before.length);
      await sweep(); // the date it was planned for is not created again
      expect(await calendarOf(who)).toHaveLength(before.length);
    });

    it('moves this and all later ones, with their notes, and tells the other person once', async () => {
      const who = await report('moveall');
      await weekly(who, { durationMinutes: 30 });
      const before = await calendarOf(who);
      const [first, second, third, fourth] = before;
      await patch(who, third!.id, { agenda: 'About the move' });
      await patch(who, fourth!.id, { status: 'cancelled' });
      const res = await patch(
        mia,
        second!.id,
        { date: addDays(second!.startDate, 2), time: '14:00', durationMinutes: 45 },
        'following',
      );
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const after = await calendarOf(who);
      expect(after[0]).toEqual({ ...first, repeatWeeks: null }); // the last one of the old series
      const moved = after.slice(1);
      expect(moved.every((i) => i.startTime === '14:00' && i.endTime === '14:45')).toBe(true);
      expect(moved.every((i) => i.repeatWeeks === 1)).toBe(true);
      expect(moved[0]!.startDate).toBe(addDays(second!.startDate, 2));
      expect(moved[1]!).toMatchObject({ id: third!.id, startDate: addDays(third!.startDate, 2) });
      expect((await read(who, third!.id)).agenda).toBe('About the move');
      expect((await read(who, fourth!.id)).status).toBe('cancelled');
      expect(moved.map((i) => i.startDate)).not.toContain(addDays(fourth!.startDate, 2));
      expect((await changes(who, second!.id)).map((c) => c.action)).toEqual(['rescheduled']);
      expect(await changes(who, third!.id)).toEqual([]);
      const series = await seriesOf(who.employeeId);
      expect(series.map((s) => s.endedOn === null)).toEqual([false, true]);
      const count = after.length;
      await sweep();
      expect(await calendarOf(who)).toHaveLength(count);
    });

    it('moves the whole series from its first meeting on, back in time too', async () => {
      const who = await report('movefirst');
      const first = await weekly(who, { date: addDays(today, 10) });
      const res = await patch(
        who,
        first.id,
        { date: addDays(today, 8), time: '09:00' },
        'following',
      );
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const items = await calendarOf(who);
      expect(items[0]).toMatchObject({ id: first.id, startDate: addDays(today, 8) });
      expect(items[1]!.startDate).toBe(addDays(today, 15));
      expect(await seriesOf(who.employeeId)).toHaveLength(1); // the empty old one is gone
    });

    it('applies only what was changed, not where the chosen one had been moved to', async () => {
      const who = await report('onlychanged');
      await weekly(who);
      const [first, second, third] = await calendarOf(who);
      const alone = addDays(second!.startDate, 1);
      await patch(who, second!.id, { date: alone, time: '15:00' });
      const following = async (body: object) => {
        const res = await patch(who, second!.id, body, 'following');
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        return [await whenOf(who, second!.id), await whenOf(who, third!.id)];
      };
      // a length: no day, no time, and nobody has to be told
      expect(await following({ durationMinutes: 45 })).toEqual([
        [alone, '15:00', '15:45'],
        [third!.startDate, '10:00', '10:45'],
      ]);
      expect(await changes(mia, second!.id)).toHaveLength(1);
      // a time: the later ones stay on their day
      expect(await following({ date: alone, time: '16:00' })).toEqual([
        [alone, '16:00', '16:45'],
        [third!.startDate, '16:00', '16:45'],
      ]);
      // a day: the series goes on from there
      const series = await seriesOf(who.employeeId);
      expect(await following({ date: addDays(alone, 1), time: '16:00' })).toEqual([
        [addDays(alone, 1), '16:00', '16:45'],
        [addDays(alone, 8), '16:00', '16:45'],
      ]);
      expect(await changes(mia, second!.id)).toHaveLength(3);
      expect(await seriesOf(who.employeeId)).toHaveLength(series.length);
      // what the sweep adds later follows the series, not the one that was moved
      await sweep(new Date(Date.now() + 14 * 86_400_000));
      const added = (await rowsOf(who.employeeId)).at(-1)!;
      expect(dateOut(added.seriesDate!)).toBe(
        addDays(first!.startDate, 7 * ((await rowsOf(who.employeeId)).length - 1) + 2),
      );
      expect(added.durationMinutes).toBe(45);
    });

    it('changes nothing when this and all later ones get what they have', async () => {
      const who = await report('nochange');
      const first = await weekly(who);
      const before = [await seriesOf(who.employeeId), await rowsOf(who.employeeId)];
      const res = await patch(who, first.id, { date: soon, time: '10:00' }, 'following');
      expect(res.status).toBe(200);
      expect([await seriesOf(who.employeeId), await rowsOf(who.employeeId)]).toEqual(before);
      expect(await changes(mia, first.id)).toHaveLength(1); // scheduled, nothing else
    });

    it('never moves a series to a day that has passed, a single one may be', async () => {
      const who = await report('backdated');
      const first = await weekly(who);
      const before = [await seriesOf(who.employeeId), await rowsOf(who.employeeId)];
      const past = { date: addDays(today, -1), time: '10:00' };
      const res = await patch(who, first.id, past, 'following');
      expect([res.status, errorBody(res).details?.[0]?.code]).toEqual([400, 'series_in_past']);
      expect([await seriesOf(who.employeeId), await rowsOf(who.employeeId)]).toEqual(before);
      expect((await patch(who, first.id, past)).status).toBe(200);
      expect((await read(who, first.id)).status).toBe('done');
      expect(await calendarOf(who)).toHaveLength(before[1]!.length - 1);
    });

    it('goes on from the new day when the chosen one had been moved far away', async () => {
      const who = await report('faraway');
      const first = await weekly(who);
      const [, second, third] = await calendarOf(who);
      await patch(who, first.id, { date: addDays(soon, 24), time: '10:00' });
      const day = addDays(today, 1);
      const res = await patch(who, first.id, { date: day, time: '10:00' }, 'following');
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const items = await calendarOf(who);
      expect(items.slice(0, 3).map((i) => [i.id, i.startDate])).toEqual([
        [first.id, day],
        [second!.id, addDays(day, 7)],
        [third!.id, addDays(day, 14)],
      ]);
    });

    it('leaves one where it is when its own day of the series has passed', async () => {
      const who = await report('landing');
      const first = await weekly(who, { date: addDays(today, 1) });
      const [, second, third] = await calendarOf(who);
      // as if each had been put off by 13 days on its own
      await system.$executeRaw`
        UPDATE "one_on_one" SET "series_date" = "series_date" - 13
        WHERE "employee_id" = ${who.employeeId}::uuid`;
      const body = { date: addDays(today, 1), time: '16:00' };
      expect((await patch(who, first.id, body, 'following')).status).toBe(200);
      expect(await whenOf(who, first.id)).toEqual([addDays(today, 1), '16:00', '16:30']);
      expect(await whenOf(who, second!.id)).toEqual([second!.startDate, '10:00', '10:30']);
      expect(await whenOf(who, third!.id)).toEqual([addDays(today, 2), '16:00', '16:30']);
    });

    it('ends a series: later empty ones disappear, what somebody wrote is kept', async () => {
      const who = await report('ends');
      await weekly(who);
      const [first, second, third, fourth, fifth] = await calendarOf(who);
      await patch(mia, third!.id, { privateNotes: 'Ask about the course' });
      await item(who, fourth!.id);
      const res = await patch(who, second!.id, { status: 'cancelled' }, 'following');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: 'cancelled', canEdit: false });
      const left = await calendarOf(who);
      expect(left.map((i) => i.id)).toEqual([first!.id]);
      expect(left[0]!.repeatWeeks).toBeNull();
      expect((await read(mia, third!.id)).status).toBe('cancelled');
      expect((await read(who, fourth!.id)).status).toBe('cancelled');
      expect((await open(who, fifth!.id)).status).toBe(404);
      expect(await changes(mia, second!.id)).toEqual([
        { meetingId: second!.id, date: second!.startDate, action: 'cancelled' },
      ]);
      await sweep();
      expect(await calendarOf(who)).toHaveLength(1);
    });

    it('cancels a single one and goes on with the next', async () => {
      const who = await report('skipone');
      const first = await weekly(who);
      const count = (await calendarOf(who)).length;
      await patch(who, first.id, { status: 'cancelled' });
      await sweep();
      const left = await calendarOf(who);
      expect(left).toHaveLength(count - 1);
      expect(left[0]).toMatchObject({ startDate: addDays(soon, 7), repeatWeeks: 1 });
    });

    it('refuses what does not fit: single meetings, notes, held and cancelled ones', async () => {
      const who = await report('refused');
      const single = await made(who);
      const first = await weekly(who, { date: addDays(soon, 1) });
      const time = { date: addDays(soon, 2), time: '11:00' };
      const reason = async (id: string, body: object) => {
        const res = await patch(who, id, body, 'following');
        const error = errorBody(res);
        return [res.status, error.details?.[0]?.code ?? error.params?.field];
      };
      expect(await reason(single.id, time)).toEqual([400, 'not_recurring']);
      expect(await reason(single.id, { status: 'cancelled' })).toEqual([400, 'not_recurring']);
      expect(await reason(first.id, { ...time, agenda: 'x' })).toEqual([
        400,
        'following_time_only',
      ]);
      expect(await reason(first.id, { status: 'done' })).toEqual([400, 'following_time_only']);
      expect(await reason(first.id, { date: '2027-03-28', time: '03:30' })).toEqual([
        400,
        'nonexistent_time',
      ]);
      await patch(who, first.id, { status: 'done' });
      expect(await reason(first.id, time)).toEqual([409, 'held']);
      await patch(who, first.id, { status: 'cancelled' });
      expect(await reason(first.id, time)).toEqual([409, 'status']);
      const bad = await who.agent
        .patch(`${api}/one-on-ones/${first.id}`)
        .query({ mode: 'all' })
        .send(time);
      expect([bad.status, errorBody(bad).code]).toEqual([400, 'VALIDATION_FAILED']);
      expect(await seriesOf(who.employeeId)).toHaveLength(1);
    });

    it('is refused to everybody but the two people', async () => {
      const who = await report('strangers');
      const first = await weekly(who);
      for (const stranger of [dan, hr, acme.admin, globex.admin]) {
        const res = await patch(stranger, first.id, { status: 'cancelled' }, 'following');
        expect(res.status, stranger.email).toBe(404);
      }
      expect((await seriesOf(who.employeeId))[0]!.endedOn).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('two people at the same moment', () => {
    /** Runs `request` while another transaction is open, which commits once the request waits for it. */
    async function during<T>(
      change: (tx: Prisma.TransactionClient) => Promise<unknown>,
      request: () => PromiseLike<T>,
    ): Promise<T> {
      let answer: Promise<T> | undefined;
      await system.$transaction(async (tx) => {
        await change(tx);
        answer = Promise.resolve(request());
        await vi.waitFor(
          async () => {
            const [waiting] = await system.$queryRaw<{ n: bigint }[]>`
              SELECT count(*) AS n FROM pg_locks l JOIN pg_stat_activity a USING (pid)
              WHERE NOT l.granted AND a.datname = current_database()`;
            expect(Number(waiting!.n)).toBeGreaterThan(0);
          },
          { timeout: 4000, interval: 20 },
        );
      });
      return answer!;
    }

    it('keeps what is being written while the series ends', async () => {
      const who = await report('writing');
      await weekly(who);
      const [first, second, third, fourth] = await calendarOf(who);
      const res = await during(
        async (tx) => {
          await tx.oneOnOne.update({
            where: { id: second!.id },
            data: { privateNotesManager: 'Just typed' },
          });
          await tx.oneOnOneActionItem.create({
            data: {
              tenantId: acme.tenantId,
              oneOnOneId: third!.id,
              ownerEmployeeId: who.employeeId,
              title: 'Just added',
            },
          });
        },
        () => patch(who, first!.id, { status: 'cancelled' }, 'following'),
      );
      expect(res.status).toBe(200);
      expect(await read(mia, second!.id)).toMatchObject({
        status: 'cancelled',
        privateNotes: 'Just typed',
      });
      const kept = await read(who, third!.id);
      expect([kept.status, kept.actionItems.length]).toEqual(['cancelled', 1]);
      expect((await open(who, fourth!.id)).status).toBe(404);
    });

    it('keeps it too when somebody leaves', async () => {
      const who = await report('leaving');
      await weekly(who);
      const [, second, third] = await calendarOf(who);
      await during(
        (tx) =>
          tx.oneOnOne.update({ where: { id: second!.id }, data: { sharedNotes: 'Handover' } }),
        () => deactivate(who),
      );
      expect(await read(mia, second!.id)).toMatchObject({
        status: 'cancelled',
        sharedNotes: 'Handover',
      });
      expect((await open(mia, third!.id)).status).toBe(404);
    });

    it('says so to whoever writes into a meeting that disappears or is cancelled', async () => {
      const who = await report('disappearing');
      await weekly(who);
      const [, second, third, fourth] = await calendarOf(who);
      const gone = (id: string) => (tx: Prisma.TransactionClient) =>
        tx.oneOnOne.delete({ where: { id } });
      expect((await during(gone(second!.id), () => item(who, second!.id))).status).toBe(404);
      const notes = () => patch(who, third!.id, { sharedNotes: 'Too late' });
      expect((await during(gone(third!.id), notes)).status).toBe(404);
      const cancelled = await during(
        (tx) => tx.oneOnOne.update({ where: { id: fourth!.id }, data: { status: 'cancelled' } }),
        () => item(who, fourth!.id),
      );
      expect([cancelled.status, errorBody(cancelled).params?.field]).toEqual([409, 'status']);
    });

    it('refuses a new time for all later ones when the chosen one has just moved', async () => {
      const who = await report('crossing');
      const first = await weekly(who);
      const body = { date: addDays(soon, 1), time: '11:00' };
      const elsewhere = zonedToUtc(soon, '17:00', ZONE)!;
      const res = await during(
        async (tx) => {
          const [series] = await seriesOf(who.employeeId);
          await tx.$queryRaw`SELECT "id" FROM "one_on_one_series" WHERE "id" = ${series!.id}::uuid FOR UPDATE`;
          await tx.oneOnOne.update({
            where: { id: first.id },
            data: { scheduledAt: elsewhere },
          });
        },
        () => patch(who, first.id, body, 'following'),
      );
      expect([res.status, errorBody(res).params?.field]).toEqual([409, 'changed']);
      expect((await read(who, first.id)).time).toBe('17:00');
      expect(await seriesOf(who.employeeId)).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('a new time zone of the workspace', () => {
    it('keeps the clock time of a series, and the moment of everything else', async () => {
      const far = 'America/New_York';
      const nomad = await workspace('nomad');
      const setZone = async (timeZone: string) => {
        const res = await nomad.admin.agent.put(`${api}/settings/workspace`).send({ timeZone });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
      };
      await setZone(ZONE);
      const boss = await onboard(nomad, 'nboss', 'manager');
      const who = await onboard(nomad, 'nworker');
      await assign(who, boss.employeeId, nomad);
      const first = await weekly(who, { date: addDays(today, 5) });
      const [, second, third] = await calendarOf(who);
      const single = await made(who, { date: addDays(today, 6) });
      await patch(who, first.id, { date: addDays(today, -2), time: '10:00' }); // it took place
      await patch(who, second!.id, { date: second!.startDate, time: '18:00' }); // moved on its own
      const instants = async () =>
        new Map((await rowsOf(who.employeeId)).map((m) => [m.id, m.scheduledAt.toISOString()]));
      const before = await instants();
      const acmeRows = await system.oneOnOne.findMany({ where: { tenantId: acme.tenantId } });

      await setZone(far);
      const after = await instants();
      for (const id of [first.id, second!.id, single.id])
        expect(after.get(id)).toBe(before.get(id));
      expect(after.get(third!.id)).toBe(zonedToUtc(third!.startDate, '10:00', far)!.toISOString());
      expect(await whenOf(who, third!.id)).toEqual([third!.startDate, '10:00', '10:30']);
      await sweep(new Date(Date.now() + 14 * 86_400_000));
      const times = (await calendarOf(who, third!.startDate, addDays(third!.startDate, 92))).map(
        (i) => i.startTime,
      );
      expect(times.length).toBeGreaterThan(after.size - 4);
      expect(new Set(times)).toEqual(new Set(['10:00']));

      await setZone(ZONE);
      expect((await instants()).get(third!.id)).toBe(before.get(third!.id));
      const other = await system.oneOnOne.findMany({ where: { tenantId: acme.tenantId } });
      const atOf = (rows: typeof other) => new Map(rows.map((m) => [m.id, +m.scheduledAt]));
      for (const [id, at] of atOf(acmeRows)) expect(atOf(other).get(id)).toBe(at);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('in the calendar', () => {
    it('shows who, when and how often to the two people, and nothing to anybody else', async () => {
      const who = await report('calendared');
      const m = await weekly(who, { durationMinutes: 45, agenda: 'Secret plan' });
      await patch(who, m.id, { sharedNotes: 'Secret talk', privateNotes: 'Secret thought' });
      await item(who, m.id, { title: 'Secret task' });
      const expected = {
        id: m.id,
        startDate: soon,
        startTime: '10:00',
        endDate: soon,
        endTime: '10:45',
        status: 'scheduled',
        repeatWeeks: 1,
      };
      expect(await calendarOf(who, soon, soon)).toEqual([
        { ...expected, other: { id: mia.employeeId, firstName: 'mia', lastName: 'Test' } },
      ]);
      const hers = await calendarOf(mia, soon, soon);
      expect(hers.find((i) => i.id === m.id)).toEqual({
        ...expected,
        other: { id: who.employeeId, firstName: 'calendared', lastName: 'Test' },
      });
      expect(JSON.stringify(hers)).not.toMatch(/Secret/);
      for (const stranger of [eve, hr, ron, acme.admin]) {
        expect((await calendarOf(stranger)).map((i) => i.id)).not.toContain(m.id);
      }
      expect(await calendarOf(globex.admin)).toEqual([]);
    });

    it('leaves cancelled ones out and shows one that ends after midnight on both days', async () => {
      const who = await report('nightowl');
      const late = await made(who, { time: '23:30', durationMinutes: 60 });
      const gone = await made(who, { time: '12:00' });
      await patch(who, gone.id, { status: 'cancelled' });
      for (const day of [soon, addDays(soon, 1)]) {
        expect((await calendarOf(who, day, day)).map((i) => [i.id, i.endDate, i.endTime])).toEqual([
          [late.id, addDays(soon, 1), '00:30'],
        ]);
      }
      expect(await calendarOf(who, addDays(soon, 2), addDays(soon, 9))).toEqual([]);
    });

    it('is empty for an account without an employee record, and checks the period', async () => {
      const record = await system.employee.findFirstOrThrow({ where: { userId: acme.admin.id } });
      await system.employee.update({ where: { id: record.id }, data: { userId: null } });
      try {
        expect(await calendarOf(acme.admin)).toEqual([]);
      } finally {
        await system.employee.update({
          where: { id: record.id },
          data: { userId: acme.admin.id },
        });
      }
      for (const query of [
        {},
        { from: today },
        { from: today, to: addDays(today, 93) },
        { from: today, to: addDays(today, -1) },
        { from: 'x', to: today },
      ]) {
        const bad = await dan.agent.get(`${api}/one-on-ones/calendar`).query(query);
        expect([bad.status, errorBody(bad).code], JSON.stringify(query)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
    });

    it('is busy time in "Find a time", for both, without saying why', async () => {
      const who = await report('busy');
      const day = workday(addDays(today, 20));
      const slots = async () => {
        const res = await dan.agent.post(`${api}/calendar/find-time`).send({
          employeeIds: [who.employeeId],
          from: day,
          to: day,
          durationMinutes: 480,
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(JSON.stringify(res.body)).not.toMatch(/one_on_one|1:1|mia/);
        return findTimeResponseSchema.parse(res.body).slots.length;
      };
      const free = await slots();
      expect(free).toBeGreaterThan(0);
      const m = await made(who, { date: day, time: '12:00', durationMinutes: 60 });
      expect(await slots()).toBe(0);
      await patch(mia, m.id, { status: 'cancelled' });
      expect(await slots()).toBe(free);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('held, and open from last time', () => {
    it('counts a planned one of an earlier day as held, and today’s as upcoming', async () => {
      const who = await report('held');
      const past = await made(who, { date: addDays(today, -1) });
      const now = await made(who, { date: today, time: '00:05' });
      expect([past.status, now.status]).toEqual(['done', 'scheduled']);
      expect(await ids(who, { status: 'upcoming' })).toEqual([now.id]);
      expect(await ids(who, { status: 'past' })).toEqual([past.id]);
      const yesterday = await calendarOf(who, addDays(today, -1), addDays(today, -1));
      expect(yesterday.map((i) => i.status)).toEqual(['done']);
      // it did not take place after all: a correction, not news
      const before = (await changes(mia, past.id)).length;
      expect((await patch(who, past.id, { status: 'cancelled' })).status).toBe(200);
      expect(await changes(mia, past.id)).toHaveLength(before);
    });

    it('brings open items of earlier meetings along, and ticks them in their own', async () => {
      const who = await report('carries');
      const first = await made(who, { date: addDays(today, -14) });
      const second = await made(who, { date: addDays(today, -7) });
      const dropped = await made(who, { date: addDays(today, -6) });
      const next = await made(who);
      const a = lastItem((await item(who, first.id, { title: 'Course list' })).body);
      const b = lastItem((await item(mia, second.id, { title: 'Budget' })).body);
      const old = lastItem((await item(who, first.id, { title: 'Long done' })).body);
      await item(who, dropped.id, { title: 'Dropped' });
      await item(who, next.id, { title: 'Its own' });
      await patch(who, dropped.id, { status: 'cancelled' });
      await system.oneOnOneActionItem.update({
        where: { id: old },
        data: { doneAt: new Date(Date.now() - 3 * 86_400_000) },
      });
      const shown = async (as: Member) =>
        (await read(as, next.id)).fromBefore.map((i) => [i.title, i.meetingId, i.done]);
      expect(await shown(who)).toEqual([
        ['Budget', second.id, false],
        ['Course list', first.id, false],
      ]);
      const [budget] = (await read(mia, next.id)).fromBefore;
      expect(budget).toMatchObject({
        id: b,
        owner: { id: mia.employeeId },
        meetingDate: addDays(today, -7),
      });
      const ticked = await mia.agent
        .patch(`${api}/one-on-ones/${first.id}/action-items/${a}`)
        .send({ done: true });
      expect(ticked.status).toBe(200);
      // ticked today: it stays for the day, so a wrong tick can be taken back
      expect(await shown(who)).toEqual([
        ['Budget', second.id, false],
        ['Course list', first.id, true],
      ]);
      // a held meeting looks back at nothing, and other people's items never appear
      expect((await read(who, second.id)).fromBefore).toEqual([]);
      const others = await made(eve);
      expect(others.fromBefore.map((i) => i.meetingId)).not.toContain(first.id);
    });

    it('shows at most 20 of them', async () => {
      const who = await report('many');
      for (const ago of [-20, -10]) {
        const m = await made(who, { date: addDays(today, ago) });
        for (let n = 0; n < 12; n += 1) await item(who, m.id, { title: `${ago} ${n}` });
      }
      const shown = (await made(who)).fromBefore;
      expect(shown).toHaveLength(20);
      expect(shown[0]!.title).toBe('-10 0');
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('leaving and a new manager', () => {
    it('ends the series of somebody who leaves and keeps what took place', async () => {
      const who = await report('leaves');
      const past = await made(who, { date: addDays(today, -2) }); // nobody marked it as done
      const first = await weekly(who);
      const second = (await calendarOf(who)).at(2)!;
      await deactivate(who);
      const rows = await rowsOf(who.employeeId);
      expect(rows.map((m) => [m.id, m.status])).toEqual([
        [past.id, 'scheduled'],
        [first.id, 'cancelled'],
      ]);
      expect((await read(mia, past.id)).status).toBe('done');
      expect((await open(mia, second.id)).status).toBe(404);
      expect((await seriesOf(who.employeeId))[0]!.endedOn).not.toBeNull();
      await sweep();
      expect(await rowsOf(who.employeeId)).toHaveLength(2);
    });

    it('ends the series of a manager who leaves, with every report', async () => {
      const boss = await onboard(acme, 'bossleaves', 'manager');
      const one = await report('bossone', boss);
      const two = await report('bosstwo', boss);
      await weekly(one);
      await weekly(two);
      await deactivate(boss);
      for (const who of [one, two]) {
        expect((await seriesOf(who.employeeId)).every((s) => s.endedOn !== null)).toBe(true);
        expect((await rowsOf(who.employeeId)).map((m) => m.status)).toEqual(['cancelled']);
      }
    });

    it('ends it with a new manager, who can start a new one', async () => {
      const who = await report('newboss');
      await weekly(who);
      await assign(who, ron.employeeId);
      expect((await rowsOf(who.employeeId)).map((m) => m.status)).toEqual(['cancelled']);
      expect(await calendarOf(who)).toEqual([]);
      const next = await made(ron, { employeeId: who.employeeId, repeatWeeks: 2 });
      expect(next).toMatchObject({ role: 'manager', repeatWeeks: 2 });
      await assign(who, ron.employeeId); // the same manager again changes nothing
      expect((await calendarOf(who)).length).toBeGreaterThan(4);
      await assign(who, null);
      expect(await calendarOf(who)).toEqual([]);
    });

    it('ends in the sweep when the two people no longer fit', async () => {
      const who = await report('unfit');
      await weekly(who);
      await system.employee.update({
        where: { id: who.employeeId },
        data: { managerId: ron.employeeId },
      });
      await sweep();
      expect((await seriesOf(who.employeeId))[0]!.endedOn).not.toBeNull();
      expect(await calendarOf(who)).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('the reminder', () => {
    const remindersOf = async (meetingId: string) =>
      (
        await system.outboxEvent.findMany({
          where: {
            type: 'one_on_one.reminder',
            params: { path: ['meetingId'], equals: meetingId },
          },
        })
      ).map((e) => e.params as Record<string, string>);
    const at = (date: string, time: string) => zonedToUtc(date, time, ZONE)!;
    /** A Monday at least three weeks ahead, so nothing is due yet. */
    const monday = (() => {
      let day = addDays(today, 21);
      while (new Date(`${day}T00:00:00Z`).getUTCDay() !== 1) day = addDays(day, 1);
      return day;
    })();

    it('goes to both people once, the day before', async () => {
      const who = await report('reminded');
      const wednesday = addDays(monday, 2);
      const m = await made(who, { date: wednesday, agenda: 'Secret plan' });
      const eveBefore = oneOnOneReminderDate(wednesday);
      await sweep(at(eveBefore, '09:30'));
      expect(await remindersOf(m.id)).toEqual([]);
      const stats = await sweep(at(eveBefore, '10:10'));
      expect(stats.meetings).toBeGreaterThanOrEqual(1);
      await sweep(at(eveBefore, '11:10'));
      const sent = await remindersOf(m.id);
      expect(sent.map((p) => p.recipientUserId).sort()).toEqual([who.id, mia.id].sort());
      expect(sent[0]).toEqual({
        recipientUserId: expect.any(String),
        meetingId: m.id,
        date: wednesday,
      });
    });

    it('comes on Friday for a Monday, again after a move, and never for a cancelled one', async () => {
      const who = await report('fridays');
      const m = await made(who, { date: monday });
      const gone = await made(who, { date: monday, time: '12:00' });
      await patch(who, gone.id, { status: 'cancelled' });
      const friday = addDays(monday, -3);
      await sweep(at(addDays(monday, -4), '18:00'));
      expect(await remindersOf(m.id)).toEqual([]);
      await sweep(at(friday, '12:30'));
      expect(await remindersOf(m.id)).toHaveLength(2);
      expect(await remindersOf(gone.id)).toEqual([]);
      await patch(mia, m.id, { date: addDays(monday, 7), time: '10:00' });
      await sweep(at(addDays(friday, 7), '12:30'));
      expect((await remindersOf(m.id)).map((p) => p.date).sort()).toEqual([
        monday,
        monday,
        addDays(monday, 7),
        addDays(monday, 7),
      ]);
    });

    it('is left out for what was scheduled later than that, and after the start', async () => {
      const who = await report('toolate');
      const tomorrow = addDays(today, 1);
      const m = await made(who, { date: tomorrow, time: '00:05' });
      const row = await system.oneOnOne.findUniqueOrThrow({ where: { id: m.id } });
      expect(row.remindedAt).not.toBeNull();
      await sweep();
      expect(await remindersOf(m.id)).toEqual([]);
      const missed = await made(who, { date: addDays(monday, 3) });
      await sweep(at(addDays(monday, 3), '10:30'));
      expect(await remindersOf(missed.id)).toEqual([]);
    });

    it('goes to active people with an account only', async () => {
      const who = await report('noaccount');
      const m = await made(who, { date: addDays(monday, 1) });
      await system.employee.update({ where: { id: who.employeeId }, data: { userId: null } });
      await sweep(at(monday, '10:30'));
      expect((await remindersOf(m.id)).map((p) => p.recipientUserId)).toEqual([mia.id]);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('privacy, other workspaces and database rules', () => {
    it('exports how often a meeting repeats, and erases the series with the meetings', async () => {
      const who = await report('erased');
      const other = await report('stays');
      await weekly(who);
      await weekly(other);
      const doc = personalDataExportSchema.parse(
        (await who.agent.get(`${api}/privacy/export`)).body,
      );
      expect(doc.oneOnOnes[0]).toMatchObject({ role: 'employee', repeatWeeks: 1 });
      await deactivate(who);
      const erased = await hr.agent
        .post(`${api}/privacy/erase/${who.employeeId}`)
        .send({ confirm: true });
      expect(erased.status, JSON.stringify(erased.body)).toBeLessThan(300);
      expect(await rowsOf(who.employeeId)).toEqual([]);
      expect(await seriesOf(who.employeeId)).toEqual([]);
      expect(await seriesOf(other.employeeId)).toHaveLength(1);
    });

    it('never mixes workspaces: the sweep and the lists stay inside each', async () => {
      const boss = await onboard(globex, 'gboss', 'manager');
      const worker = await onboard(globex, 'gworker');
      await assign(worker, boss.employeeId, globex);
      const m = await weekly(worker);
      await sweep();
      const rows = await system.oneOnOne.findMany({ where: { employeeId: worker.employeeId } });
      expect(new Set(rows.map((r) => r.tenantId))).toEqual(new Set([globex.tenantId]));
      for (const who of [dan, mia, hr, acme.admin]) {
        expect((await open(who, m.id)).status).toBe(404);
        expect((await calendarOf(who)).map((i) => i.id)).not.toContain(m.id);
      }
      const list = await boss.agent.get(`${api}/one-on-ones`);
      expect(oneOnOneListSchema.parse(list.body).items.map((i) => i.id)).toEqual([m.id]);
    });

    it('keeps the rules in the database when the application is bypassed', async () => {
      const who = await report('bypassed');
      const pair = {
        tenantId: acme.tenantId,
        managerEmployeeId: mia.employeeId,
        employeeId: who.employeeId,
      };
      const base = {
        ...pair,
        intervalWeeks: 1,
        startDate: new Date(`${soon}T00:00:00Z`),
        startTime: '10:00',
        durationMinutes: 30,
      };
      const refuse = (data: object) =>
        expect(
          system.oneOnOneSeries.create({ data: { ...base, ...data } as never }),
          JSON.stringify(data),
        ).rejects.toThrow();
      await refuse({ intervalWeeks: 3 });
      await refuse({ durationMinutes: 14 });
      await refuse({ durationMinutes: 241 });
      await refuse({ startTime: '25:00' });
      await refuse({ managerEmployeeId: who.employeeId }); // with oneself
      await refuse({ employeeId: UNKNOWN });
      await refuse({ tenantId: globex.tenantId }); // people of another workspace
      const series = await system.oneOnOneSeries.create({ data: base });
      await refuse({}); // a second open one
      await system.oneOnOneSeries.create({ data: { ...base, endedOn: base.startDate } });
      const meeting = {
        ...pair,
        scheduledAt: new Date(`${soon}T08:00:00Z`),
        seriesId: series.id,
        seriesDate: base.startDate,
      };
      await system.oneOnOne.create({ data: meeting });
      await expect(system.oneOnOne.create({ data: meeting })).rejects.toThrow(); // the same date twice
      await expect(
        system.oneOnOne.create({ data: { ...meeting, seriesDate: null } }),
      ).rejects.toThrow();
      await expect(
        system.oneOnOne.create({ data: { ...meeting, seriesId: null } }),
      ).rejects.toThrow();
    });
  });
});
