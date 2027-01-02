import {
  addDays,
  calendarLinkCreatedSchema,
  calendarLinkListSchema,
  calendarLinkSchema,
  MAX_CALENDAR_LINKS,
  personalDataExportSchema,
  weekday,
  type CalendarLinkPart,
} from '@intime/contracts';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, httpWorkspaceHelpers, UNKNOWN, type Member } from './support/http-workspace.js';
import {
  acme,
  adminEmployeeId,
  annual,
  app,
  asTenant,
  dan,
  decide,
  eve,
  globex,
  gus,
  hr,
  manage,
  mia,
  notificationsOf,
  onboard,
  request,
  setUpLeave,
  sick,
  system,
  today,
} from './support/leave-workspace.js';

const api = '/api/v1';
const ALL: CalendarLinkPart[] = ['events', 'leave', 'meetings', 'days_off'];

interface Entry {
  uid: string;
  title: string;
  [line: string]: string | undefined;
}

/** The entries of a file as another calendar reads them: folded lines put together again. */
function entriesOf(file: string): Entry[] {
  const lines = file.replace(/\r\n /g, '').split('\r\n');
  const entries: Entry[] = [];
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') entries.push({ uid: '', title: '' });
    const [name = '', ...rest] = line.split(':');
    const entry = entries.at(-1);
    if (!entry) continue;
    entry[name] = rest.join(':');
    if (name === 'UID') entry.uid = rest.join(':');
    if (name === 'SUMMARY') entry.title = rest.join(':');
  }
  return entries;
}

describe.skipIf(!testDbUrls())('calendar links (real database)', () => {
  setUpLeave();
  const { agent } = httpWorkspaceHelpers(() => app);

  /** A Monday at least two weeks away, so leave there can still be requested. */
  const monday = (() => {
    let day = addDays(today, 14);
    while (weekday(day) !== 1) day = addDays(day, 1);
    return day;
  })();
  const ics = (date: string) => date.replaceAll('-', '');

  const connect = async (who: Member, parts: CalendarLinkPart[] = ALL, kind = 'google') => {
    const res = await who.agent.post(`${api}/calendar/links`).send({ kind, parts });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return calendarLinkCreatedSchema.parse(res.body);
  };
  /** Another calendar looks at the address: no cookies, another sender every time. */
  const look = (address: string) => agent().get(new URL(address).pathname);
  const entries = async (address: string) => {
    const res = await look(address);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return entriesOf(res.text);
  };
  const titles = async (who: Member, parts: CalendarLinkPart[] = ALL) =>
    (await entries((await connect(who, parts)).address)).map((entry) => entry.title);
  const links = async (who: Member) => {
    const res = await who.agent.get(`${api}/calendar/links`);
    expect(res.status).toBe(200);
    return calendarLinkListSchema.parse(res.body);
  };
  const newEvent = async (who: Member, body: object) => {
    const res = await who.agent.post(`${api}/calendar/events`).send({
      scope: 'personal',
      allDay: false,
      startDate: monday,
      endDate: monday,
      startTime: '10:00',
      endTime: '11:00',
      ...body,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body as { id: string };
  };
  const allowLinks = async (calendarLinks: boolean) => {
    const res = await acme.admin.agent.put(`${api}/settings/workspace`).send({ calendarLinks });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  };

  afterEach(async () => {
    await system.calendarLink.deleteMany();
  });

  describe('what another calendar gets', () => {
    let foreignTeam: string;

    beforeAll(async () => {
      const department = (await hr.agent.post(`${api}/org/departments`).send({ name: 'Product' }))
        .body.id;
      const team = async (name: string, members: string[]) => {
        const { id } = (
          await hr.agent.post(`${api}/org/teams`).send({ name, departmentId: department })
        ).body as { id: string };
        await hr.agent.put(`${api}/org/teams/${id}/members`).send({ employeeIds: members });
        return id;
      };
      const ownTeam = await team('A', [dan.employeeId, mia.employeeId]);
      foreignTeam = await team('B', [gus.employeeId]);

      await newEvent(dan, {
        title: 'Dentist',
        location: 'Main street 5',
        description: 'secret description',
      });
      await newEvent(gus, { title: 'Private of Gus' });
      await newEvent(hr, {
        title: 'Party',
        scope: 'company',
        allDay: true,
        startTime: undefined,
        endTime: undefined,
      });
      await newEvent(hr, { title: 'Team day', scope: 'team', teamId: ownTeam });
      await newEvent(hr, { title: 'Of another team', scope: 'team', teamId: foreignTeam });
      await newEvent(mia, { title: 'Not answered', attendeeIds: [dan.employeeId] });
      const declined = await newEvent(mia, { title: 'Declined', attendeeIds: [dan.employeeId] });
      await dan.agent
        .put(`${api}/calendar/events/${declined.id}/response`)
        .send({ response: 'declined' });
      const series = await newEvent(dan, {
        title: 'Weekly',
        recurrence: { freq: 'weekly', interval: 1, weekdays: [0], count: 3 },
      });
      const gone = await dan.agent
        .delete(`${api}/calendar/events/${series.id}`)
        .query({ mode: 'this', occurrence: addDays(monday, 7) });
      expect(gone.status).toBe(204);

      for (const [type, offset, approved] of [
        [annual, 0, true],
        [sick, 7, true],
        [annual, 14, false],
      ] as const) {
        const res = await request(dan, type, {
          startDate: addDays(monday, offset + 1),
          endDate: addDays(monday, offset + 2),
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        if (approved && res.body.status === 'pending') {
          expect((await decide(mia, res.body.id, 'approve')).status).toBe(200);
        }
      }
      const colleague = await request(eve, annual, {
        startDate: addDays(monday, 21),
        endDate: addDays(monday, 21),
      });
      expect((await decide(dan, colleague.body.id, 'approve')).status).toBe(403);

      const meeting = await mia.agent.post(`${api}/one-on-ones`).send({
        employeeId: dan.employeeId,
        date: monday,
        time: '14:00',
        durationMinutes: 30,
        agenda: 'secret agenda',
      });
      expect(meeting.status, JSON.stringify(meeting.body)).toBe(201);

      // National days exist too, but only what HR added is shown.
      await hr.agent.put(`${api}/leave/settings`).send({ defaultCountry: 'BG' });
      for (const [name, country] of [
        ['Foundation day', null],
        ['Bridge day', 'BG'],
        ['For Germany', 'DE'],
      ] as const) {
        const res = await hr.agent
          .post(`${api}/leave/holidays`)
          .send({ date: addDays(monday, 4), name, country });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
      }
    });

    it('has every part, and answers as a calendar file that nobody else may keep', async () => {
      const { address } = await connect(dan);
      const res = await look(address);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
      expect(res.headers['cache-control']).toBe('private, no-store');
      expect(res.headers['content-disposition']).toBe('attachment; filename="intime.ics"');
      expect(res.headers['set-cookie']).toBeUndefined();
      const found = entriesOf(res.text);
      expect(found.map((entry) => entry.title).sort()).toEqual(
        [
          '1:1 with mia Test',
          'Bridge day',
          'Dentist',
          'Foundation day',
          'Leave',
          'Leave',
          'Not answered',
          'Party',
          'Team day',
          'Weekly',
          'Weekly',
        ].sort(),
      );
      const by = (title: string) => found.filter((entry) => entry.title === title);
      expect(by('Dentist')[0]).toMatchObject({
        LOCATION: 'Main street 5',
        STATUS: 'CONFIRMED',
        TRANSP: 'OPAQUE',
        DTSTART: expect.stringMatching(new RegExp(`^${ics(monday)}T0[78]0000Z$`)),
      });
      expect(by('Not answered')[0]).toMatchObject({ STATUS: 'TENTATIVE' });
      expect(by('Party')[0]).toMatchObject({
        'DTSTART;VALUE=DATE': ics(monday),
        'DTEND;VALUE=DATE': ics(addDays(monday, 1)),
      });
      // The cancelled Monday of the series is missing, the one after it is there.
      expect(by('Weekly').map((entry) => entry.DTSTART?.slice(0, 8))).toEqual([
        ics(monday),
        ics(addDays(monday, 14)),
      ]);
      expect(by('Leave').map((entry) => entry['DTSTART;VALUE=DATE'])).toEqual([
        ics(addDays(monday, 1)),
        ics(addDays(monday, 8)),
      ]);
      expect(new Set(found.map((entry) => entry.uid)).size).toBe(found.length);
    });

    it('never has a description, a guest, an agenda, a kind of leave or anything of somebody else', async () => {
      for (const who of [dan, mia, hr]) {
        const { text } = await look((await connect(who)).address);
        expect(text).not.toMatch(
          /secret|DESCRIPTION|ATTENDEE|ORGANIZER|sick|annual|krank|@|Private of Gus|eve Test/i,
        );
      }
    });

    it.each([
      ['events', ['Dentist', 'Not answered', 'Party', 'Team day', 'Weekly', 'Weekly']],
      ['leave', ['Leave', 'Leave']],
      ['meetings', ['1:1 with mia Test']],
      ['days_off', ['Bridge day', 'Foundation day']],
    ] as const)('has only "%s" when nothing else was picked', async (part, expected) => {
      expect((await titles(dan, [part])).sort()).toEqual([...expected].sort());
    });

    it('has only the own teams of HR, who may see all of them in InTime', async () => {
      const inApp = await hr.agent
        .get(`${api}/calendar/events`)
        .query({ from: monday, to: monday });
      expect(JSON.stringify(inApp.body)).toContain('Of another team');
      const found = await titles(hr, ['events']);
      expect(found).toContain('Party');
      expect(found).not.toContain('Of another team');
      expect(found).not.toContain('Team day');
      expect(await titles(gus, ['events'])).toContain('Of another team');
    });

    it('has every day of a daily event up to a year ahead, and one over several weeks once', async () => {
      const ivy = await onboard(acme, 'ivy');
      await newEvent(ivy, {
        title: 'Daily',
        startDate: addDays(today, -120),
        endDate: addDays(today, -120),
        recurrence: { freq: 'daily', interval: 1 },
      });
      // Across the day on which the second piece of the period starts.
      await newEvent(ivy, {
        title: 'Fair',
        allDay: true,
        startTime: undefined,
        endTime: undefined,
        startDate: addDays(today, -10),
        endDate: addDays(today, 10),
      });
      const { address } = await connect(ivy, ['events']);
      const found = await entries(address);
      const daily = found.filter((entry) => entry.title === 'Daily');
      expect(daily).toHaveLength(92 + 1 + 366);
      expect(daily[0]?.DTSTART).toContain(ics(addDays(today, -92)));
      expect(daily.at(-1)?.DTSTART).toContain(ics(addDays(today, 366)));
      expect(found.filter((entry) => entry.title === 'Fair')).toHaveLength(1);
    });

    it('speaks the language of the person, and calls sick leave what it calls all leave', async () => {
      await system.user.update({ where: { id: dan.id }, data: { locale: 'bg' } });
      const found = await titles(dan, ['leave', 'meetings']);
      await system.user.update({ where: { id: dan.id }, data: { locale: null } });
      expect(found.sort()).toEqual(['1:1 с mia Test', 'Отсъствие', 'Отсъствие']);
    });

    it('works for an account without an employee record', async () => {
      const { member } = httpWorkspaceHelpers(() => app);
      const pia = await member(acme, 'pia@acme.eu');
      await system.employee.deleteMany({ where: { userId: pia.id } });
      expect((await titles(pia)).sort()).toEqual(['Bridge day', 'Foundation day', 'Party']);
    });

    it('follows the rights of this moment', async () => {
      const role = (body: object) => ({ name: 'Calendar only', ...body });
      const grant = (...codes: string[]) => ({
        grants: codes.map((code) => ({ code, scope: 'own' })),
      });
      const made = await acme.admin.agent
        .post(`${api}/roles`)
        .send(role(grant('calendar.manage_own', 'leave.view')));
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      await acme.admin.agent.put(`${api}/users/${dan.id}/roles`).send({ roleIds: [made.body.id] });
      const { address } = await connect(dan);
      // No right to 1:1s: that part is left out although it was picked.
      let found = (await entries(address)).map((entry) => entry.title);
      expect(found).toContain('Leave');
      expect(found).not.toContain('1:1 with mia Test');

      const change = (...codes: string[]) =>
        acme.admin.agent.put(`${api}/roles/${made.body.id}`).send(role(grant(...codes)));
      expect((await change('calendar.manage_own')).status).toBe(200);
      found = (await entries(address)).map((entry) => entry.title);
      expect(found).not.toContain('Leave');
      expect(found).toContain('Dentist');

      expect((await change('leave.view')).status).toBe(200);
      expect((await look(address)).status).toBe(404);
      expect((await dan.agent.get(`${api}/calendar/links`)).status).toBe(403);
      await acme.admin.agent
        .put(`${api}/users/${dan.id}/roles`)
        .send({ roleIds: [acme.roleIds.employee] });
      expect((await look(address)).status).toBe(200);
    });
  });

  describe('the address', () => {
    it('is told once, and only its fingerprint is stored', async () => {
      const res = await dan.agent
        .post(`${api}/calendar/links`)
        .send({ kind: 'apple', parts: ['events'] });
      expect(res.headers['cache-control']).toBe('no-store');
      const { address, link } = calendarLinkCreatedSchema.parse(res.body);
      const secret = /\/api\/v1\/calendar\/feed\/([\w-]{43})\.ics$/.exec(address)?.[1];
      expect(secret).toBeTruthy();
      const row = await system.calendarLink.findUniqueOrThrow({ where: { id: link.id } });
      expect(row).toMatchObject({ tenantId: acme.tenantId, userId: dan.id, kind: 'apple' });
      expect(JSON.stringify(row)).not.toContain(secret);
      expect(JSON.stringify(await links(dan))).not.toContain(secret);
    });

    it('tells when it was last read', async () => {
      const { address, link } = await connect(dan);
      expect(link.lastReadAt).toBeNull();
      expect((await links(dan)).items[0]?.lastReadAt).toBeNull();
      const before = Date.now();
      await entries(address);
      const readAt = (await links(dan)).items[0]?.lastReadAt;
      expect(Date.parse(readAt!)).toBeGreaterThanOrEqual(before - 1000);
    });

    it('gives the same answer for everything that is not an address, with or without a login', async () => {
      const { address } = await connect(dan);
      const path = new URL(address).pathname;
      const wrong = `${api}/calendar/feed/${'A'.repeat(43)}.ics`;
      const answers = await Promise.all(
        [
          wrong,
          path.slice(0, -5),
          `${path}x`,
          path.replace(/.(?=\.ics$)/, (c) => (c === 'A' ? 'B' : 'A')),
          `${api}/calendar/feed/..%2f..%2fauth`,
          `${api}/calendar/feed/%27%20OR%201=1`,
        ].map((url) => agent().get(url)),
      );
      for (const res of [...answers, await dan.agent.get(wrong)]) {
        expect(res.status, res.text).toBe(404);
        const { code, message } = errorBody(res);
        expect({ code, message }).toEqual({ code: 'NOT_FOUND', message: 'Calendar not found' });
      }
      // The ending only helps other programs; the address works without it.
      expect((await agent().get(path.replace(/\.ics$/, ''))).status).toBe(200);
    });

    it('is not answered more than twelve times an hour, and others are not touched by it', async () => {
      const { address } = await connect(dan);
      for (let i = 0; i < 12; i++) expect((await look(address)).status).toBe(200);
      const res = await look(address);
      expect(res.status).toBe(429);
      expect(errorBody(res).code).toBe('RATE_LIMITED');
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(3000);
      expect((await look((await connect(dan)).address)).status).toBe(200);
    });

    it('opens nothing else: it is not a login', async () => {
      const { address } = await connect(dan);
      const secret = new URL(address).pathname.split('/').at(-1)!.replace('.ics', '');
      for (const path of ['calendar/links', 'calendar/events', 'auth/me', 'privacy/export']) {
        const res = await agent()
          .get(`${api}/${path}`)
          .set('Authorization', `Bearer ${secret}`)
          .set('Cookie', `intime_session=${secret}; intime_access=${secret}`);
        expect(res.status, path).toBe(401);
      }
      expect((await agent().post(new URL(address).pathname)).status).toBe(404);
    });
  });

  describe('connecting and disconnecting', () => {
    it('lists, changes and ends own links only', async () => {
      const mine = await connect(dan, ['events']);
      const other = await connect(eve, ['leave'], 'outlook');
      expect(await links(dan)).toEqual({ enabled: true, items: [mine.link] });

      const patch = (who: Member, id: string, parts: unknown) =>
        who.agent.patch(`${api}/calendar/links/${id}`).send({ parts });
      const changed = await patch(dan, mine.link.id, ['leave', 'days_off']);
      expect(changed.status).toBe(200);
      expect(calendarLinkSchema.parse(changed.body).parts.sort()).toEqual(['days_off', 'leave']);
      // The address stays, what is behind it is another choice.
      expect((await look(mine.address)).status).toBe(200);

      const gwen = await onboard(globex, 'gwen');
      for (const who of [eve, hr, acme.admin, gwen]) {
        expect((await patch(who, mine.link.id, ['events'])).status).toBe(404);
        const res = await who.agent.delete(`${api}/calendar/links/${mine.link.id}`);
        expect(res.status).toBe(404);
      }
      expect((await patch(dan, UNKNOWN, ['events'])).status).toBe(404);
      expect((await patch(dan, 'x', ['events'])).status).toBe(400);
      expect((await links(gwen)).items).toEqual([]);

      expect((await dan.agent.delete(`${api}/calendar/links/${mine.link.id}`)).status).toBe(204);
      expect((await look(mine.address)).status).toBe(404);
      expect((await links(dan)).items).toEqual([]);
      expect((await look(other.address)).status).toBe(200);
    });

    it.each([
      ['no part', { kind: 'google', parts: [] }],
      ['an unknown part', { kind: 'google', parts: ['salary'] }],
      ['the same part twice', { kind: 'google', parts: ['events', 'events'] }],
      ['an unknown calendar', { kind: 'icq', parts: ['events'] }],
      ['somebody else as owner', { kind: 'google', parts: ['events'], userId: UNKNOWN }],
    ])('refuses %s', async (_what, body) => {
      const res = await dan.agent.post(`${api}/calendar/links`).send(body);
      expect(res.status).toBe(400);
      expect(errorBody(res).code).toBe('VALIDATION_FAILED');
    });

    it('allows five per person, also when many are asked for at once', async () => {
      const answers = await Promise.all(
        Array.from({ length: MAX_CALENDAR_LINKS + 3 }, () =>
          dan.agent.post(`${api}/calendar/links`).send({ kind: 'other', parts: ['events'] }),
        ),
      );
      expect(answers.filter((res) => res.status === 201)).toHaveLength(MAX_CALENDAR_LINKS);
      const refused = answers.filter((res) => res.status !== 201);
      for (const res of refused) {
        expect(res.status).toBe(409);
        expect(errorBody(res)).toMatchObject({ code: 'CONFLICT', params: { field: 'limit' } });
      }
      await connect(eve);
    });

    it('tells the person, without the address', async () => {
      const { address, link } = await connect(gus);
      const secret = new URL(address).pathname.split('/').at(-1)!.slice(0, 43);
      const [newest] = (await notificationsOf(gus)).filter((n) => n.type === 'calendar.connected');
      expect(newest?.params).toEqual({ linkId: link.id });
      const queued = await system.outboxEvent.findMany({ where: { tenantId: acme.tenantId } });
      expect(JSON.stringify(queued)).not.toContain(secret);
      const sent = httpWorkspaceHelpers(() => app).mailer().sent;
      const mail = sent.filter((m) => m.to === gus.email).at(-1);
      expect(mail?.text).toContain('/calendar?connect=1');
      expect(JSON.stringify(sent)).not.toContain(secret);
    });
  });

  describe('when it stops', () => {
    it('with the switch of the company: all at once, and back again', async () => {
      const mine = await connect(dan);
      const gwen = await onboard(globex, 'gina');
      const elsewhere = await connect(gwen);
      await allowLinks(false);
      expect((await look(mine.address)).status).toBe(404);
      expect((await look(elsewhere.address)).status).toBe(200);
      expect(await links(dan)).toMatchObject({ enabled: false, items: [{ id: mine.link.id }] });
      const refused = await dan.agent
        .post(`${api}/calendar/links`)
        .send({ kind: 'google', parts: ['events'] });
      expect(refused.status).toBe(403);
      // Ending one is always possible.
      const second = await dan.agent.delete(`${api}/calendar/links/${mine.link.id}`);
      expect(second.status).toBe(204);

      await allowLinks(true);
      expect((await look(mine.address)).status).toBe(404);
      expect((await look((await connect(dan)).address)).status).toBe(200);
    });

    it('with the account: disabled and enabled again', async () => {
      const ivo = await onboard(acme, 'ivo');
      const { address } = await connect(ivo);
      const set = (what: 'disable' | 'enable') =>
        acme.admin.agent.post(`${api}/users/${ivo.id}/${what}`).send({});
      expect((await set('disable')).status).toBeLessThan(300);
      expect((await look(address)).status).toBe(404);
      expect((await set('enable')).status).toBeLessThan(300);
      expect((await look(address)).status).toBe(200);
    });

    it('for good when somebody leaves, and only theirs', async () => {
      const leo = await onboard(acme, 'leo');
      await manage(acme, leo.employeeId, adminEmployeeId);
      const { address, link } = await connect(leo);
      const stays = await connect(dan);
      const res = await hr.agent
        .post(`${api}/employees/${leo.employeeId}/deactivate`)
        .send({ terminationDate: today });
      expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
      expect((await look(address)).status).toBe(404);
      expect(await system.calendarLink.findUnique({ where: { id: link.id } })).toBeNull();
      expect((await look(stays.address)).status).toBe(200);
    });
  });

  describe('personal data', () => {
    it('is listed in the export without the address, and goes with an erasure', async () => {
      const pam = await onboard(acme, 'pam');
      const { address, link } = await connect(pam, ['events', 'leave'], 'outlook');
      const res = await pam.agent.get(`${api}/privacy/export`);
      expect(personalDataExportSchema.parse(res.body).calendarLinks).toEqual([
        {
          kind: 'outlook',
          parts: ['events', 'leave'],
          createdAt: link.createdAt,
          lastReadAt: null,
        },
      ]);
      const secret = new URL(address).pathname.split('/').at(-1)!.slice(0, 43);
      const row = await system.calendarLink.findUniqueOrThrow({ where: { id: link.id } });
      expect(JSON.stringify(res.body)).not.toContain(secret);
      expect(JSON.stringify(res.body)).not.toContain(row.tokenHash);

      const left = await hr.agent
        .post(`${api}/employees/${pam.employeeId}/deactivate`)
        .send({ terminationDate: today });
      expect(left.status).toBeLessThan(300);
      // One that was there anyway, as if the hook had missed it.
      await system.calendarLink.create({
        data: {
          tenantId: acme.tenantId,
          userId: pam.id,
          kind: 'google',
          parts: ['events'],
          tokenHash: 'a'.repeat(64),
        },
      });
      const erased = await hr.agent
        .post(`${api}/privacy/erase/${pam.employeeId}`)
        .send({ confirm: true });
      expect(erased.status, JSON.stringify(erased.body)).toBeLessThan(300);
      expect(await system.calendarLink.count({ where: { userId: pam.id } })).toBe(0);
    });
  });

  describe('the database', () => {
    it('keeps the links of a workspace to itself', async () => {
      const { link } = await connect(dan);
      const where = { id: link.id };
      await asTenant(globex.tenantId, async (tx) => {
        expect(await tx.calendarLink.findMany()).toEqual([]);
        expect((await tx.calendarLink.updateMany({ where, data: { kind: 'other' } })).count).toBe(
          0,
        );
        expect((await tx.calendarLink.deleteMany({ where })).count).toBe(0);
      });
      const foreign = { kind: 'google', parts: ['events'], tokenHash: 'b'.repeat(64) };
      // Neither a row of another workspace nor one for a person of it.
      await expect(
        asTenant(globex.tenantId, (tx) =>
          tx.calendarLink.create({
            data: { ...foreign, tenantId: acme.tenantId, userId: dan.id },
          }),
        ),
      ).rejects.toThrow();
      await expect(
        asTenant(globex.tenantId, (tx) =>
          tx.calendarLink.create({ data: { ...foreign, userId: dan.id } }),
        ),
      ).rejects.toThrow();
      expect(await system.calendarLink.count({ where })).toBe(1);
    });

    it.each([
      ['the secret itself', { tokenHash: 'A'.repeat(43) }],
      ['an unknown calendar', { kind: 'icq' }],
      ['an unknown part', { parts: ['salary'] }],
      ['no part', { parts: [] }],
    ])('does not take %s', async (_what, change) => {
      await expect(
        system.calendarLink.create({
          data: {
            tenantId: acme.tenantId,
            userId: dan.id,
            kind: 'google',
            parts: ['events'],
            tokenHash: 'c'.repeat(64),
            ...change,
          },
        }),
      ).rejects.toThrow();
    });
  });
});
