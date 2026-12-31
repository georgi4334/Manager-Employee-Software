import {
  addDays,
  attendanceRecordSchema,
  attendanceStatusSchema,
  zonedToUtc,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, httpWorkspaceHelpers, UNKNOWN, type Member } from './support/http-workspace.js';
import {
  accept,
  acme,
  ago,
  app,
  checkIn,
  checkOut,
  dan,
  day,
  entry,
  eve,
  globex,
  gus,
  hoursAgo,
  hr,
  insertRecord,
  list,
  manage,
  mia,
  notesOf,
  onboard,
  setUpAttendance,
  system,
  today,
  ZONE,
} from './support/attendance-workspace.js';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe.skipIf(!testDbUrls())('attendance over HTTP (real database)', () => {
  setUpAttendance();

  describe('the clock', () => {
    it('checks in, shows the open record, and checks out with the duration', async () => {
      const person = await onboard(acme, 'clockx');
      const empty = attendanceStatusSchema.parse(
        (await person.agent.get('/api/v1/attendance/status')).body,
      );
      expect(empty).toMatchObject({ open: null, records: [], minutes: 0, today });

      const res = await checkIn(person, { mode: 'remote', note: ' from home ' });
      expect(res.status).toBe(201);
      const open = attendanceRecordSchema.parse(res.body);
      expect(open).toMatchObject({
        mode: 'remote',
        note: 'from home',
        open: true,
        minutes: null,
        endTime: null,
        source: 'clock',
        date: today,
      });
      expect(open.startTime).toMatch(/^\d{2}:\d{2}$/);
      const status = attendanceStatusSchema.parse(
        (await person.agent.get('/api/v1/attendance/status')).body,
      );
      expect(status.open?.id).toBe(open.id);

      await sleep(20);
      const out = await checkOut(person);
      expect(out.status).toBe(200);
      expect(attendanceRecordSchema.parse(out.body)).toMatchObject({
        id: open.id,
        open: false,
        minutes: 0,
      });
      expect(
        attendanceStatusSchema.parse((await person.agent.get('/api/v1/attendance/status')).body)
          .open,
      ).toBeNull();
    });

    it('refuses a second check-in and a check-out without an open record', async () => {
      const person = await onboard(acme, 'clocktwice');
      const noOpen = await checkOut(person);
      expect([noOpen.status, errorBody(noOpen).params]).toEqual([409, { field: 'open' }]);
      expect((await checkIn(person)).status).toBe(201);
      const again = await checkIn(person, { mode: 'remote' });
      expect([again.status, errorBody(again).params]).toEqual([409, { field: 'open' }]);
      expect(
        await system.attendanceRecord.count({ where: { employeeId: person.employeeId } }),
      ).toBe(1);
    });

    it('lets only one of two simultaneous check-ins through', async () => {
      const person = await onboard(acme, 'clockrace');
      const results = await Promise.all([
        checkIn(person),
        checkIn(person, { mode: 'field' }),
        checkIn(person),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      expect(
        await system.attendanceRecord.count({
          where: { employeeId: person.employeeId, checkOutAt: null },
        }),
      ).toBe(1);
    });

    it.each([
      ['no mode', {}],
      ['an unknown mode', { mode: 'beach' }],
      ['a note over 200 characters', { mode: 'office', note: 'x'.repeat(201) }],
      ['somebody else (mass assignment)', { mode: 'office', employeeId: UNKNOWN }],
      ['a time (the server clock decides)', { mode: 'office', at: '2026-01-01T08:00:00Z' }],
    ])('rejects a check-in with %s', async (_label, body) => {
      const person = await onboard(acme, `bad${Math.random().toString(36).slice(2, 7)}`);
      const res = await checkIn(person, body);
      expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
    });

    it('closes an open record at the time the person really left, within limits', async () => {
      const person = await onboard(acme, 'clockat');
      await insertRecord(person.employeeId, hoursAgo(5), null);
      const bad = async (at: string, code: string) => {
        const res = await checkOut(person, { at });
        expect([res.status, errorBody(res).details?.[0]?.code]).toEqual([400, code]);
      };
      await bad(new Date(Date.now() + 3_600_000).toISOString(), 'in_future');
      await bad(hoursAgo(6).toISOString(), 'before_check_in');
      expect((await checkOut(person, { at: 'tomorrow' })).status).toBe(400);
      const ok = await checkOut(person, { at: hoursAgo(2).toISOString() });
      expect(attendanceRecordSchema.parse(ok.body)).toMatchObject({ minutes: 180, open: false });
    });

    it('does not close a record that is more than 16 hours old without a leaving time', async () => {
      const person = await onboard(acme, 'clockstale');
      await insertRecord(person.employeeId, hoursAgo(20), null);
      const res = await checkOut(person);
      expect([res.status, errorBody(res).details?.[0]?.code]).toEqual([400, 'too_long']);
      expect((await checkIn(person)).status).toBe(409); // still open: it has to be dealt with first
      const fixed = await checkOut(person, { at: hoursAgo(15).toISOString() });
      expect(fixed.status).toBe(200);
      expect((await checkIn(person)).status).toBe(201);
    });

    it('needs an active employee record, and a signed-in user', async () => {
      const lone = await (async () => {
        await acme.admin.agent.post('/api/v1/users/invitations').send({ email: 'loneatt@acme.eu' });
        return accept('loneatt@acme.eu');
      })();
      expect([
        (await checkIn(lone)).status,
        (await lone.agent.get('/api/v1/attendance/status')).status,
      ]).toEqual([404, 404]);
      const { agent } = httpWorkspaceHelpers(() => app);
      expect(
        (await agent().post('/api/v1/attendance/check-in').send({ mode: 'office' })).status,
      ).toBe(401);
      const gone = await onboard(acme, 'clockgone');
      await hr.agent.post(`/api/v1/employees/${gone.employeeId}/deactivate`).send({});
      expect((await checkIn(gone)).status).toBe(401); // the account is disabled with the employee
    });
  });

  describe('typing in a period', () => {
    it('records a day in the workspace time zone', async () => {
      const person = await onboard(acme, 'entryx', 'manager');
      const res = await entry(
        person,
        day(ago(1), '09:00', '17:30', { note: 'Client site', mode: 'field' }),
      );
      expect(res.status).toBe(201);
      const r = attendanceRecordSchema.parse(res.body);
      expect(r).toMatchObject({
        date: ago(1),
        startTime: '09:00',
        endTime: '17:30',
        minutes: 510,
        mode: 'field',
        note: 'Client site',
        source: 'entry',
        open: false,
        canEdit: true,
      });
      expect(r.checkInAt).toBe(zonedToUtc(ago(1), '09:00', ZONE)!.toISOString());
      expect(r.checkOutAt).toBe(zonedToUtc(ago(1), '17:30', ZONE)!.toISOString());
    });

    it('allows the last 7 days for yourself, not the 8th and not the future', async () => {
      const person = await onboard(acme, 'entrywindow', 'manager');
      expect((await entry(person, day(ago(7)))).status).toBe(201);
      for (const [label, date] of [
        ['eighth day back', ago(8)],
        ['tomorrow', addDays(today, 1)],
      ] as const) {
        const res = await entry(person, day(date));
        expect([res.status, errorBody(res).code], label).toEqual([400, 'VALIDATION_FAILED']);
      }
      const future = await entry(person, day(today, '08:00', '23:59'));
      expect([future.status, errorBody(future).details?.[0]?.code]).toEqual([400, 'in_future']);
    });

    it('refuses overlaps but allows records that touch', async () => {
      const person = await onboard(acme, 'entryoverlap', 'manager');
      expect((await entry(person, day(ago(2), '09:00', '12:00'))).status).toBe(201);
      for (const [from, to] of [
        ['11:00', '13:00'],
        ['08:00', '09:30'],
        ['09:30', '10:30'],
        ['08:00', '18:00'],
      ]) {
        const res = await entry(person, day(ago(2), from, to));
        expect([res.status, errorBody(res).params], `${from}-${to}`).toEqual([
          409,
          { field: 'overlap' },
        ]);
      }
      expect((await entry(person, day(ago(2), '12:00', '13:00'))).status).toBe(201); // starts when the first ends
      expect((await entry(person, day(ago(2), '08:00', '09:00'))).status).toBe(201); // ends when the first starts
    });

    it('refuses an entry that overlaps an open record', async () => {
      const person = await onboard(acme, 'entryopen', 'manager');
      await insertRecord(person.employeeId, zonedToUtc(ago(3), '10:00', ZONE)!, null);
      const res = await entry(person, day(ago(3), '09:00', '11:00'));
      expect([res.status, errorBody(res).params]).toEqual([409, { field: 'overlap' }]);
      expect((await entry(person, day(ago(3), '08:00', '10:00'))).status).toBe(201); // ends when the open one starts
      expect((await entry(person, day(ago(4), '08:00', '09:00'))).status).toBe(201); // the day before
    });

    it.each([
      ['an end before the start', day(ago(3), '17:00', '09:00')],
      ['an end equal to the start', day(ago(3), '09:00', '09:00')],
      ['more than 16 hours', day(ago(3), '00:00', '17:00')],
      ['a bad time', day(ago(3), '9am', '17:00')],
      ['a bad date', day('2026-02-30')],
      ['an unknown mode', day(ago(3), '09:00', '10:00', { mode: 'moon' })],
      ['a source (mass assignment)', day(ago(3), '09:00', '10:00', { source: 'correction' })],
    ])('rejects %s', async (_label, body) => {
      const person = await onboard(
        acme,
        `entrybad${Math.random().toString(36).slice(2, 6)}`,
        'manager',
      );
      const res = await entry(person, body);
      expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
    });

    it('allows exactly 16 hours', async () => {
      const person = await onboard(acme, 'entry16', 'manager');
      // a recent day of exactly 24 hours: on a clock-change day 00:00-16:00 is 15 or 17 real hours
      const plain = [3, 4, 5]
        .map(ago)
        .find(
          (d) =>
            (zonedToUtc(addDays(d, 1), '00:00', ZONE)?.getTime() ?? 0) -
              (zonedToUtc(d, '00:00', ZONE)?.getTime() ?? 0) ===
            24 * 3600_000,
        )!;
      const res = await entry(person, day(plain, '00:00', '16:00'));
      expect(attendanceRecordSchema.parse(res.body).minutes).toBe(960);
    });

    it('knows that a time can be missing when the clocks go forward', async () => {
      const person = await onboard(acme, 'entrygap');
      // 29 March 2026: 03:00 jumps to 04:00 in Sofia; on 26 October 2025 the clocks go back.
      const res = await entry(hr, {
        ...day('2026-03-29', '03:30', '05:00'),
        employeeId: person.employeeId,
      });
      expect([res.status, errorBody(res).details?.[0]?.code]).toEqual([400, 'nonexistent_time']);
      const fine = await entry(hr, {
        ...day('2026-03-29', '04:00', '05:00'),
        employeeId: person.employeeId,
      });
      expect(attendanceRecordSchema.parse(fine.body).minutes).toBe(60);
      const longDay = await entry(hr, {
        ...day('2025-10-26', '00:00', '04:00'),
        employeeId: person.employeeId,
      });
      expect(attendanceRecordSchema.parse(longDay.body).minutes).toBe(5 * 60); // the 03:00-04:00 hour happens twice
    });
  });

  describe('corrections by other people', () => {
    it('lets a manager correct a report (and below) but nobody outside the scope, and tells the person', async () => {
      const w = day(ago(20));
      const forDan = await entry(mia, {
        ...w,
        employeeId: dan.employeeId,
        note: 'Forgot to check in',
      });
      expect(forDan.status).toBe(201);
      expect(attendanceRecordSchema.parse(forDan.body)).toMatchObject({
        source: 'correction',
        canEdit: true,
      });
      expect((await entry(mia, { ...w, employeeId: eve.employeeId })).status).toBe(201); // below, scope "team"
      const outside = await entry(mia, { ...w, employeeId: gus.employeeId });
      expect([outside.status, errorBody(outside).code]).toEqual([403, 'FORBIDDEN']);
      expect((await entry(mia, { ...w, employeeId: hr.employeeId })).status).toBe(403);
      expect((await entry(hr, { ...w, employeeId: gus.employeeId })).status).toBe(201);

      const notes = await notesOf(dan);
      const note = notes.find((n) => n.type === 'attendance.corrected');
      expect(note?.params).toEqual({ date: ago(20), action: 'created' });
      expect(JSON.stringify(note)).not.toContain('Forgot'); // the times are ruled out by the exact params above
    });

    it('does not let employees correct anybody, nor managers themselves on old days', async () => {
      const w = day(ago(21));
      for (const who of [dan, eve, gus]) {
        const res = await entry(who, { ...w, employeeId: mia.employeeId });
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      }
      for (const who of [mia, hr]) {
        const own = await entry(who, w); // yourself: only the last 7 days
        expect([own.status, errorBody(own).details?.[0]?.code]).toEqual([400, 'too_far_in_past']);
        const viaId = await entry(who, { ...w, employeeId: who.employeeId });
        expect(viaId.status).toBe(400);
      }
    });

    it('lets plain employees only check in and out: no typing in, changing or deleting their own', async () => {
      const person = await onboard(acme, 'plainx');
      await manage(acme, person.employeeId, mia.employeeId);
      const typed = await entry(person, day(ago(1)));
      expect([typed.status, errorBody(typed).code]).toEqual([403, 'FORBIDDEN']);
      const viaId = await entry(person, { ...day(ago(1)), employeeId: person.employeeId });
      expect(viaId.status).toBe(403);

      // a record their manager typed in for them: visible, not changeable by them
      const record = attendanceRecordSchema.parse(
        (await entry(mia, { ...day(ago(2)), employeeId: person.employeeId })).body,
      );
      expect((await list(person, { from: ago(2), to: ago(2) })).items[0]?.canEdit).toBe(false);
      const patch = await person.agent
        .patch(`/api/v1/attendance/records/${record.id}`)
        .send({ mode: 'remote' });
      expect([patch.status, errorBody(patch).code]).toEqual([403, 'FORBIDDEN']);
      expect((await person.agent.delete(`/api/v1/attendance/records/${record.id}`)).status).toBe(
        403,
      );

      // the clock still works, and the open record cannot be edited either
      const open = attendanceRecordSchema.parse((await checkIn(person)).body);
      expect(open.canEdit).toBe(false);
      expect(
        (await person.agent.patch(`/api/v1/attendance/records/${open.id}`).send({ note: 'x' }))
          .status,
      ).toBe(403);
      expect((await checkOut(person)).status).toBe(200);

      // their manager still corrects it
      expect(
        (await mia.agent.patch(`/api/v1/attendance/records/${record.id}`).send({ mode: 'remote' }))
          .status,
      ).toBe(200);
    });

    it('rejects unknown employees and employees of other workspaces', async () => {
      const foreign = await system.employee.findFirstOrThrow({
        where: { tenantId: globex.tenantId },
      });
      for (const id of [UNKNOWN, foreign.id]) {
        const res = await entry(hr, { ...day(ago(22)), employeeId: id });
        expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
      }
      expect(
        (await entry(hr, { ...day(addDays(today, 1)), employeeId: gus.employeeId })).status,
      ).toBe(400);
    });

    it('changes and deletes records: owner within 7 days, correctors for their scope, audited without times', async () => {
      const person = await onboard(acme, 'chgx', 'manager');
      await manage(acme, person.employeeId, mia.employeeId);
      const created = attendanceRecordSchema.parse((await entry(person, day(ago(2)))).body);
      const patch = (who: Member, id: string, body: object) =>
        who.agent.patch(`/api/v1/attendance/records/${id}`).send(body);

      // the owner
      const own = await patch(person, created.id, {
        startTime: '08:30',
        endTime: '16:00',
        mode: 'remote',
        note: 'Changed',
      });
      expect(attendanceRecordSchema.parse(own.body)).toMatchObject({
        startTime: '08:30',
        endTime: '16:00',
        minutes: 450,
        mode: 'remote',
        note: 'Changed',
        source: 'entry',
      });
      expect(
        attendanceRecordSchema.parse((await patch(person, created.id, { note: null })).body).note,
      ).toBeNull();

      // the manager (correction), the colleague (refused)
      const byManager = await patch(mia, created.id, { endTime: '17:00' });
      expect(attendanceRecordSchema.parse(byManager.body)).toMatchObject({
        endTime: '17:00',
        source: 'correction',
      });
      expect((await patch(gus, created.id, { mode: 'office' })).status).toBe(403);
      expect((await patch(eve, created.id, { mode: 'office' })).status).toBe(403);
      const notes = await notesOf(person);
      expect(
        notes.filter((n) => n.type === 'attendance.corrected' && n.params.action === 'updated'),
      ).toHaveLength(1); // the manager's change only
      const logs = await system.auditLog.findMany({ where: { entityId: created.id } });
      expect(logs.map((l) => l.action)).toEqual(['attendance.updated']);
      // Only the values: the entry also has its own timestamp, which can read 17:00.
      expect(JSON.stringify(logs.map((l) => [l.before, l.after]))).not.toMatch(
        /17:00|08:30|Changed/,
      );

      // deleting
      expect((await person.agent.delete(`/api/v1/attendance/records/${created.id}`)).status).toBe(
        204,
      );
      expect((await person.agent.delete(`/api/v1/attendance/records/${created.id}`)).status).toBe(
        404,
      );
      const second = attendanceRecordSchema.parse((await entry(person, day(ago(3)))).body);
      expect((await gus.agent.delete(`/api/v1/attendance/records/${second.id}`)).status).toBe(403);
      expect((await mia.agent.delete(`/api/v1/attendance/records/${second.id}`)).status).toBe(204);
      expect((await notesOf(person)).some((n) => n.params.action === 'deleted')).toBe(true);
    });

    it('does not let the owner change records older than 7 days, but the manager and HR can', async () => {
      const person = await onboard(acme, 'oldx');
      await manage(acme, person.employeeId, mia.employeeId);
      const old = attendanceRecordSchema.parse(
        (await entry(hr, { ...day(ago(30)), employeeId: person.employeeId })).body,
      );
      expect((await list(person, { from: ago(30), to: ago(30) })).items[0]?.canEdit).toBe(false); // seen by the owner
      const mine = await person.agent
        .patch(`/api/v1/attendance/records/${old.id}`)
        .send({ mode: 'remote' });
      expect([mine.status, errorBody(mine).code]).toEqual([403, 'FORBIDDEN']);
      expect((await person.agent.delete(`/api/v1/attendance/records/${old.id}`)).status).toBe(403);
      expect(
        (await mia.agent.patch(`/api/v1/attendance/records/${old.id}`).send({ mode: 'remote' }))
          .status,
      ).toBe(200);
      expect((await hr.agent.delete(`/api/v1/attendance/records/${old.id}`)).status).toBe(204);
    });

    it('never lets a corrector rewrite their own old records', async () => {
      const mine = attendanceRecordSchema.parse((await entry(mia, day(ago(5)))).body);
      await system.attendanceRecord.update({
        where: { id: mine.id },
        data: { workDate: new Date(`${ago(45)}T00:00:00Z`) },
      });
      const res = await mia.agent
        .patch(`/api/v1/attendance/records/${mine.id}`)
        .send({ mode: 'remote' });
      expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      expect((await mia.agent.delete(`/api/v1/attendance/records/${mine.id}`)).status).toBe(403);
    });

    it('closes open records only by checking out, but lets mode and note change', async () => {
      const person = await onboard(acme, 'openedit', 'manager');
      const open = attendanceRecordSchema.parse((await checkIn(person)).body);
      const patch = (b: object) =>
        person.agent.patch(`/api/v1/attendance/records/${open.id}`).send(b);
      const times = await patch({ endTime: '17:00' });
      expect([times.status, errorBody(times).details?.[0]?.code]).toEqual([400, 'open_record']);
      expect(
        attendanceRecordSchema.parse((await patch({ mode: 'remote', note: 'Moved home' })).body),
      ).toMatchObject({ mode: 'remote', note: 'Moved home', open: true });
    });

    it('refuses edits that overlap, are empty, malformed or for unknown records', async () => {
      const person = await onboard(acme, 'editbad', 'manager');
      await entry(person, day(ago(4), '09:00', '12:00'));
      const second = attendanceRecordSchema.parse(
        (await entry(person, day(ago(4), '13:00', '14:00'))).body,
      );
      const patch = (id: string, b: object) =>
        person.agent.patch(`/api/v1/attendance/records/${id}`).send(b);
      const clash = await patch(second.id, { startTime: '11:00' });
      expect([clash.status, errorBody(clash).params]).toEqual([409, { field: 'overlap' }]);
      for (const body of [
        {},
        { startTime: '9' },
        { employeeId: UNKNOWN },
        { source: 'clock' },
        { endTime: '12:00' },
      ]) {
        expect((await patch(second.id, body)).status, JSON.stringify(body)).toBe(400);
      }
      expect((await patch(UNKNOWN, { mode: 'office' })).status).toBe(404);
      expect(
        (await person.agent.patch('/api/v1/attendance/records/nope').send({ mode: 'office' }))
          .status,
      ).toBe(400);
    });
  });
});
