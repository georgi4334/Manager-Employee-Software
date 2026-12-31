import {
  attendanceRecordSchema,
  attendanceStatusSchema,
  attendanceTarget,
  todayIn,
  utcToZoned,
} from '@intime/contracts';
import { describe, expect, it, vi } from 'vitest';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import { SweepRegistry } from '../src/modules/notifications/sweep.js';
import { testDbUrls } from './db-urls.js';
import { errorBody, type Member } from './support/http-workspace.js';
import {
  acme,
  app,
  checkIn,
  checkOut,
  day,
  entry,
  globex,
  hoursAgo,
  insertRecord,
  manage,
  mia,
  notesOf,
  onboard,
  setUpAttendance,
  system,
  today,
  ZONE,
} from './support/attendance-workspace.js';

describe.skipIf(!testDbUrls())('attendance over HTTP (real database)', () => {
  setUpAttendance();

  describe('auto check-out', () => {
    // the switch needs a working day with the target still ahead: some cases only run then
    const workday = attendanceTarget(today) > 0;
    const localNow = () => utcToZoned(new Date(), ZONE).time;
    const setAuto = (who: Member, body: object) =>
      who.agent.put('/api/v1/attendance/auto-checkout').send(body);
    const statusOf = async (who: Member) =>
      attendanceStatusSchema.parse((await who.agent.get('/api/v1/attendance/status')).body);
    const stored = (id: string) =>
      system.attendanceRecord.findUniqueOrThrow({
        where: { id },
        select: { checkOutAt: true, autoCheckoutAt: true, remindedAt: true },
      });

    it.runIf(workday)(
      'closes the day at 8 hours, shown on the workspace clock, and can be turned off',
      async () => {
        const person = await onboard(acme, 'autoa');
        const open = attendanceRecordSchema.parse((await checkIn(person)).body);
        const res = await setAuto(person, { enabled: true });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        const status = attendanceStatusSchema.parse(res.body);
        const at = new Date(Date.parse(open.checkInAt) + 480 * 60_000);
        expect(status.autoCheckout).toEqual({
          at: at.toISOString(),
          time: utcToZoned(at, ZONE).time,
        });
        expect((await stored(open.id)).autoCheckoutAt?.toISOString()).toBe(at.toISOString());

        const off = attendanceStatusSchema.parse((await setAuto(person, { enabled: false })).body);
        expect(off.autoCheckout).toBeNull();
        expect((await stored(open.id)).autoCheckoutAt).toBeNull();
        expect((await checkOut(person)).status).toBe(200);
      },
    );

    it.runIf(workday && localNow() >= '02:30')(
      'counts the finished records of the day and moves when one is typed in',
      async () => {
        const person = await onboard(acme, 'autob');
        await manage(acme, person.employeeId, mia.employeeId);
        expect(
          (await entry(mia, { ...day(today, '00:10', '01:10'), employeeId: person.employeeId }))
            .status,
        ).toBe(201);
        const open = attendanceRecordSchema.parse((await checkIn(person)).body);
        const set = attendanceStatusSchema.parse((await setAuto(person, { enabled: true })).body);
        expect(set.autoCheckout?.at).toBe(
          new Date(Date.parse(open.checkInAt) + 420 * 60_000).toISOString(),
        );
        // the manager types in one more hour of today: the moment comes an hour earlier
        expect(
          (await entry(mia, { ...day(today, '01:15', '02:15'), employeeId: person.employeeId }))
            .status,
        ).toBe(201);
        expect((await statusOf(person)).autoCheckout?.at).toBe(
          new Date(Date.parse(open.checkInAt) + 360 * 60_000).toISOString(),
        );
        expect((await checkOut(person)).status).toBe(200);
      },
    );

    it('checks out at the exact moment, however late the next read comes, and lets you check in again', async () => {
      const person = await onboard(acme, 'autoc');
      const due = hoursAgo(2);
      const row = await insertRecord(person.employeeId, hoursAgo(10), null, {
        autoCheckoutAt: due,
      });
      const status = await statusOf(person);
      expect(status.open).toBeNull();
      expect(status.autoCheckout).toBeNull();
      expect((await stored(row.id)).checkOutAt?.toISOString()).toBe(due.toISOString());
      // the person is told once: the day and the time on the workspace clock, nothing else
      await statusOf(person);
      const notices = (await notesOf(person)).filter(
        (n) => n.type === 'attendance.auto_checked_out',
      );
      expect(notices).toHaveLength(1);
      expect(notices[0]!.params).toEqual({
        date: todayIn(ZONE, hoursAgo(10)),
        time: utcToZoned(due, ZONE).time,
      });
      // nothing waits for a manual check-out, and the next day starts normally
      expect((await checkOut(person)).status).toBe(409);
      expect((await checkIn(person)).status).toBe(201);
      expect((await checkOut(person)).status).toBe(200);
    });

    it('is closed by the hourly sweep too, also when nobody looks', async () => {
      const person = await onboard(acme, 'autod');
      const due = hoursAgo(1);
      const row = await insertRecord(person.employeeId, hoursAgo(9), null, { autoCheckoutAt: due });
      const stats = await app.get(RemindersService).run();
      expect(stats.autoCheckouts).toBeGreaterThanOrEqual(1);
      expect((await stored(row.id)).checkOutAt?.toISOString()).toBe(due.toISOString());
      // a second run closes nothing and tells nobody again
      await app.get(RemindersService).run();
      const notices = (await notesOf(person)).filter(
        (n) => n.type === 'attendance.auto_checked_out',
      );
      expect(notices).toHaveLength(1);
      expect(notices[0]!.params).toMatchObject({ time: utcToZoned(due, ZONE).time });
    });

    it('is not reported as forgotten when closing it failed in this sweep', async () => {
      const person = await onboard(acme, 'autol');
      const due = hoursAgo(5);
      const row = await insertRecord(person.employeeId, hoursAgo(13), null, {
        autoCheckoutAt: due,
      });
      const closing = app
        .get(SweepRegistry)
        .list()
        .find((step) => step.name === 'autoCheckouts')!;
      const spy = vi.spyOn(closing, 'run').mockRejectedValue(new Error('db down'));
      try {
        await app.get(RemindersService).run();
      } finally {
        spy.mockRestore();
      }
      expect(await stored(row.id)).toMatchObject({ checkOutAt: null, remindedAt: null });
      // the next sweep closes it at its moment
      await app.get(RemindersService).run();
      expect((await stored(row.id)).checkOutAt?.toISOString()).toBe(due.toISOString());
      expect((await notesOf(person)).some((n) => n.type === 'attendance.reminder')).toBe(false);
    });

    it('settles a due record of somebody else before lists and presence show it', async () => {
      const due = hoursAgo(1);
      const person = await onboard(acme, 'autok');
      await manage(acme, person.employeeId, mia.employeeId);
      const row = await insertRecord(person.employeeId, hoursAgo(5), null, { autoCheckoutAt: due });
      const res = await mia.agent.get('/api/v1/attendance/today');
      expect(res.status).toBe(200);
      expect((await stored(row.id)).checkOutAt?.toISOString()).toBe(due.toISOString());
    });

    it('forgets the moment when you check out by hand first', async () => {
      const person = await onboard(acme, 'autoe');
      const row = await insertRecord(person.employeeId, new Date(Date.now() - 60_000), null, {
        autoCheckoutAt: new Date(Date.now() + 3_600_000),
      });
      expect((await checkOut(person)).status).toBe(200);
      const after = await stored(row.id);
      expect(after.autoCheckoutAt).toBeNull();
      expect(after.checkOutAt).not.toBeNull();
      expect((await notesOf(person)).some((n) => n.type === 'attendance.auto_checked_out')).toBe(
        false,
      );
    });

    it('refuses without an open record, with a bad body, or once the target is reached', async () => {
      const person = await onboard(acme, 'autof');
      const none = await setAuto(person, { enabled: true });
      expect(none.status).toBe(409);
      expect(errorBody(none).params).toEqual({ field: 'open' });
      expect((await setAuto(person, {})).status).toBe(400);
      expect((await setAuto(person, { enabled: true, at: 'x' })).status).toBe(400);
      // somebody of another workspace has no record here either
      const outsider = await onboard(globex, 'autog');
      expect((await setAuto(outsider, { enabled: true })).status).toBe(409);

      // an open record from an earlier day never checks out by itself
      const old = await insertRecord(person.employeeId, hoursAgo(30), null);
      const res = await setAuto(person, { enabled: true });
      expect(res.status).toBe(400);
      expect(errorBody(res).details?.[0]).toMatchObject({ path: 'enabled', code: 'not_today' });
      await system.attendanceRecord.delete({ where: { id: old.id } });
    });

    it.runIf(!workday)('has nothing to check out at on a day off', async () => {
      const person = await onboard(acme, 'autoh');
      expect((await checkIn(person)).status).toBe(201);
      const res = await setAuto(person, { enabled: true });
      expect(res.status).toBe(400);
      expect(errorBody(res).details?.[0]).toMatchObject({ code: 'day_off' });
    });

    it.runIf(workday && localNow() >= '09:30')(
      'has nothing to wait for once 8 hours are recorded',
      async () => {
        const person = await onboard(acme, 'autoi');
        await manage(acme, person.employeeId, mia.employeeId);
        expect(
          (await entry(mia, { ...day(today, '00:30', '08:30'), employeeId: person.employeeId }))
            .status,
        ).toBe(201);
        expect((await checkIn(person)).status).toBe(201);
        const res = await setAuto(person, { enabled: true });
        expect(res.status).toBe(400);
        expect(errorBody(res).details?.[0]).toMatchObject({ code: 'target_reached' });
      },
    );

    it('is refused by the database outside the record (before the check-in or past 16 hours)', async () => {
      const person = await onboard(acme, 'autoj');
      await expect(
        insertRecord(person.employeeId, hoursAgo(2), null, { autoCheckoutAt: hoursAgo(3) }),
      ).rejects.toThrow();
      await expect(
        insertRecord(person.employeeId, hoursAgo(2), null, {
          autoCheckoutAt: new Date(Date.now() + 15 * 3_600_000),
        }),
      ).rejects.toThrow();
    });
  });
});
