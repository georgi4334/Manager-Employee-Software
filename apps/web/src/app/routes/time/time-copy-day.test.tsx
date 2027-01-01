import { addDays, type CreateTimeEntryRequest, type TimeEntry } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { uuid } from '@/testing/person-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
} from '@/testing/server';
import { entry, P1, serve, week, WEEK } from '@/testing/time-fixtures';
import { renderApp } from '@/testing/utils';

/** "Same as Monday": an empty day takes the hours of the last one (docs/adr/0051-fewer-clicks.md). */
const WEB = { id: P1, code: 'WEB', name: 'Website' };
const OPS = { id: uuid(2), code: 'OPS', name: 'Operations' };
const TUESDAY = '2026-10-27';
const FRIDAY = '2026-10-30';

const monday = [
  entry(1, { minutes: 240, task: { id: uuid(9), key: 'WEB-3' }, note: 'Call with the client' }),
  entry(2, { minutes: 120, project: OPS, isBillable: false }),
  entry(3, { minutes: 90 }),
];

interface Logged {
  entries: TimeEntry[];
  status?: 'submitted' | 'approved';
  /** What the server says to a new entry; nothing means it takes it. */
  refuse?: (body: CreateTimeEntryRequest) => Response | undefined;
}

/** Weeks that keep what is added and lose what is deleted, so the page shows what a real one would. */
function serveWeeks({ entries, status, refuse }: Logged) {
  let saved = [...entries];
  const calls = { ...serve(), created: [] as CreateTimeEntryRequest[] };
  const sum = (items: TimeEntry[]) => items.reduce((total, e) => total + (e.minutes ?? 0), 0);
  server.use(
    http.get(`${API}/time/week`, ({ request }) => {
      const weekStart = new URL(request.url).searchParams.get('weekStart')!;
      calls.weeks.push(weekStart);
      const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
      const items = saved.filter((e) => dates.includes(e.workDate));
      return HttpResponse.json(
        week({
          weekStart,
          status: status ?? null,
          entries: items,
          days: dates.map((date) => ({
            date,
            minutes: sum(items.filter((e) => e.workDate === date)),
          })),
          totalMinutes: sum(items),
          billableMinutes: sum(items.filter((e) => e.isBillable)),
        }),
      );
    }),
    http.post(`${API}/time/entries`, async ({ request }) => {
      const body = (await request.json()) as CreateTimeEntryRequest;
      calls.created.push(body);
      const refusal = refuse?.(body);
      if (refusal) return refusal;
      const added = entry(20 + calls.created.length, {
        project: body.projectId === P1 ? WEB : OPS,
        workDate: body.workDate,
        minutes: body.minutes,
        isBillable: body.isBillable ?? true,
      });
      saved.push(added);
      return HttpResponse.json(added, { status: 201 });
    }),
    http.delete(`${API}/time/entries/:id`, ({ params }) => {
      calls.deletes.push(String(params.id));
      saved = saved.filter((e) => e.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}

const today = (date: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${date}T10:00:00Z`));
};
afterEach(() => vi.useRealTimers());

const open = async () => {
  await renderApp('/time');
  return userEvent.setup();
};
const sameAs = () => screen.queryByRole('button', { name: /^Same as/ });
/** The day's own buttons are there, so what is not there will not come any more either. */
const dayIsShown = () => screen.findByRole('group', { name: 'Days of the week' });
const closed = () =>
  errorResponse('VALIDATION_FAILED', 400, {
    details: [{ path: 'projectId', code: 'project_closed', message: 'x' }],
  });

describe('the same as the day before', () => {
  it('gives an empty day the hours of the last one, without its notes', async () => {
    today(TUESDAY);
    const calls = serveWeeks({ entries: monday });
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'Same as Monday (7:30 h)' }));

    const list = await screen.findByRole('list', { name: 'Entries of Tuesday 27 Oct' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(calls.created).toEqual([
      { projectId: P1, taskId: uuid(9), workDate: TUESDAY, minutes: 240, isBillable: true },
      { projectId: OPS.id, workDate: TUESDAY, minutes: 120, isBillable: false },
      { projectId: P1, workDate: TUESDAY, minutes: 90, isBillable: true },
    ]);
    expect(await screen.findByText('3 entries added, 7:30 h')).toBeInTheDocument();
    expect(sameAs()).not.toBeInTheDocument();
    // the button is gone: the focus is on the day it filled, not lost
    expect(screen.getByRole('region', { name: 'Entries of Tuesday 27 Oct' })).toHaveFocus();
  });

  it('takes back exactly what was added', async () => {
    today(TUESDAY);
    const calls = serveWeeks({ entries: monday });
    const user = await open();
    await user.click(await screen.findByRole('button', { name: /^Same as Monday/ }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));

    expect(await screen.findByText('Nothing logged on this day.')).toBeInTheDocument();
    expect(calls.deletes).toEqual([uuid(521), uuid(522), uuid(523)]);
    expect(screen.getByRole('button', { name: /^Monday 26 Oct: 7:30 h/ })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^Same as Monday/ })).toBeEnabled();
  });

  it('takes the last day of the week before on a Monday', async () => {
    today('2026-11-02');
    const calls = serveWeeks({
      entries: [...monday, entry(4, { workDate: FRIDAY, minutes: 480 })],
    });
    await open();
    expect(await screen.findByRole('button', { name: 'Same as Friday (8:00 h)' })).toBeEnabled();
    expect(calls.weeks).toEqual(['2026-11-02', WEEK]);
  });

  it('says the date of a day that is a week back or more', async () => {
    today('2026-11-02');
    serveWeeks({ entries: monday });
    await open();
    expect(
      await screen.findByRole('button', { name: 'Same as Monday 26 Oct (7:30 h)' }),
    ).toBeInTheDocument();
  });

  it('reads the week before only when this one has nothing to take', async () => {
    today(TUESDAY);
    const calls = serveWeeks({ entries: monday });
    await open();
    await screen.findByRole('button', { name: /^Same as Monday/ });
    expect(calls.weeks).toEqual([WEEK]);
  });

  describe('is not offered', () => {
    it('for a day that has hours, at the weekend or in the future', async () => {
      today(TUESDAY);
      serveWeeks({ entries: monday });
      const user = await open();
      await screen.findByRole('button', { name: /^Same as Monday/ });
      for (const day of [/^Monday 26 Oct/, /^Wednesday 28 Oct/, /^Saturday 31 Oct/]) {
        await user.click(screen.getByRole('button', { name: day }));
        expect(screen.getByRole('button', { name: day })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: 'Add an entry for this day' })).toBeEnabled();
        expect(sameAs()).not.toBeInTheDocument();
      }
    });

    it('at the weekend when the days before have hours', async () => {
      today('2026-11-01'); // the Sunday of the week
      serveWeeks({ entries: monday });
      const user = await open();
      await dayIsShown();
      await user.click(screen.getByRole('button', { name: /^Saturday 31 Oct/ }));
      expect(sameAs()).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^Friday 30 Oct/ }));
      expect(sameAs()).toBeInTheDocument();
    });

    it.each(['submitted', 'approved'] as const)('in a week that is %s', async (status) => {
      today(TUESDAY);
      const calls = serveWeeks({ entries: monday, status });
      await open();
      await dayIsShown();
      expect(screen.getByText('Nothing logged on this day.')).toBeInTheDocument();
      expect(sameAs()).not.toBeInTheDocument();
      expect(calls.weeks).toEqual([WEEK]);
    });

    it('to somebody who may not log time', async () => {
      server.use(...signedInHandlers(userWithPermissions({ 'time.view': 'own' })));
      today(TUESDAY);
      serveWeeks({ entries: monday });
      await open();
      await dayIsShown();
      expect(sameAs()).not.toBeInTheDocument();
    });

    it('when two weeks have no hours before this day', async () => {
      today(TUESDAY);
      const calls = serveWeeks({ entries: [] });
      await open();
      await dayIsShown();
      await waitFor(() => expect(calls.weeks).toEqual([WEEK, '2026-10-19']));
      expect(sameAs()).not.toBeInTheDocument();
    });

    it('while an entry is being typed', async () => {
      today(TUESDAY);
      serveWeeks({ entries: monday });
      const user = await open();
      await screen.findByRole('button', { name: /^Same as Monday/ });
      await user.click(screen.getByRole('button', { name: 'Add an entry for this day' }));
      expect(sameAs()).not.toBeInTheDocument();
    });
  });

  describe('when something is refused', () => {
    it('names the project that is finished and adds the rest', async () => {
      today(TUESDAY);
      serveWeeks({
        entries: monday,
        refuse: (body) => (body.projectId === OPS.id ? closed() : undefined),
      });
      const user = await open();
      await user.click(await screen.findByRole('button', { name: /^Same as Monday/ }));

      const list = await screen.findByRole('list', { name: 'Entries of Tuesday 27 Oct' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
      expect(await screen.findByText('2 entries added, 5:30 h')).toBeInTheDocument();
      const problem = 'OPS · Operations was not copied: This project is finished.';
      expect(screen.getByText(problem)).toBeInTheDocument();

      // it belongs to this day, and goes when the copy is taken back
      await user.click(screen.getByRole('button', { name: /^Monday 26 Oct/ }));
      expect(screen.queryByText(problem)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^Tuesday 27 Oct/ }));
      expect(screen.getByText(problem)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Undo' }));
      expect(await screen.findByText('Nothing logged on this day.')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText(problem)).not.toBeInTheDocument());
    });

    it('confirms nothing when nothing was added', async () => {
      today(TUESDAY);
      const calls = serveWeeks({ entries: monday.slice(1, 2), refuse: closed });
      const user = await open();
      await user.click(await screen.findByRole('button', { name: 'Same as Monday (2:00 h)' }));
      expect(await screen.findByText(/^OPS · Operations was not copied/)).toBeInTheDocument();
      expect(calls.created).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Same as Monday/ })).toBeEnabled();
    });

    it('stops at a week that was locked in the meantime', async () => {
      today(TUESDAY);
      const calls = serveWeeks({
        entries: monday,
        refuse: () => errorResponse('CONFLICT', 409, { params: { field: 'locked' } }),
      });
      const user = await open();
      await user.click(await screen.findByRole('button', { name: /^Same as Monday/ }));
      expect(
        await screen.findByText('This week is submitted or approved and cannot be changed.'),
      ).toBeInTheDocument();
      expect(calls.created).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    });

    it('says so when Undo does not work, also with another day open, and offers it again', async () => {
      today(TUESDAY);
      const calls = serveWeeks({ entries: monday });
      const user = await open();
      await user.click(await screen.findByRole('button', { name: /^Same as Monday/ }));
      const undo = await screen.findByRole('button', { name: 'Undo' });
      await user.click(screen.getByRole('button', { name: /^Monday 26 Oct/ }));
      server.use(
        http.delete(`${API}/time/entries/:id`, () => errorResponse('INTERNAL_ERROR', 500), {
          once: true,
        }),
      );
      await user.click(undo);
      const problem = await screen.findByRole('alert');
      expect(problem).toHaveTextContent(
        /^The copied hours of Tuesday 27 Oct were not all removed: /,
      );
      expect(calls.deletes).toEqual([]);
      await user.click(within(problem).getByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(calls.deletes).toHaveLength(3));
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    });

    it('takes an entry that was deleted by hand for taken back', async () => {
      today(TUESDAY);
      const calls = serveWeeks({ entries: monday });
      const user = await open();
      await user.click(await screen.findByRole('button', { name: /^Same as Monday/ }));
      const undo = await screen.findByRole('button', { name: 'Undo' });
      server.use(
        http.delete(`${API}/time/entries/${uuid(521)}`, () => errorResponse('NOT_FOUND', 404)),
      );
      await user.click(undo);
      await waitFor(() => expect(calls.deletes).toEqual([uuid(522), uuid(523)]));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});
