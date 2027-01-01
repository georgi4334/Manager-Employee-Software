import type { EarlierActionItem } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import {
  DAN,
  EVE,
  MIA,
  as,
  detail,
  item,
  people,
  serveDetail,
  serveList,
  summary,
} from '@/testing/meeting-fixtures';
import { ME, own, uuid } from '@/testing/person-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
} from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

const both = people([
  { relation: 'manager', p: MIA },
  { relation: 'report', p: EVE },
]);

/** Opens the form on the 1:1 page. */
async function openForm() {
  await renderApp('/one-on-ones');
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Schedule a 1:1' }));
  return { user, form: within(screen.getByRole('form', { name: 'Schedule a 1:1' })) };
}

describe('a 1:1 that repeats', () => {
  it('is scheduled with one tap, every 1, 2 or 4 weeks', async () => {
    as('employee');
    const calls = serveList();
    server.use(http.get(`${API}/one-on-ones/${uuid(509)}`, () => HttpResponse.json(detail(9))));
    const { user, form } = await openForm();
    const repeat = within(form.getByRole('group', { name: 'Repeat' }));
    expect(repeat.getAllByRole('radio').map((r) => r.parentElement?.textContent)).toEqual([
      'Once',
      'Every week',
      'Every 2 weeks',
      'Every 4 weeks',
    ]);
    expect(repeat.getByRole('radio', { name: 'Once' })).toBeChecked();
    expect(form.queryByText('Goes on until one of you ends it.')).not.toBeInTheDocument();
    await user.click(repeat.getByText('Every 2 weeks'));
    expect(form.getByText('Goes on until one of you ends it.')).toBeInTheDocument();
    await user.type(form.getByLabelText('Date'), '2026-11-02');
    await user.type(form.getByLabelText('Time'), '10:00');
    await user.click(form.getByRole('button', { name: 'Schedule' }));
    await waitFor(() =>
      expect(calls.post).toEqual([
        { date: '2026-11-02', time: '10:00', durationMinutes: 30, repeatWeeks: 2 },
      ]),
    );
  });

  it('says when the two already have one', async () => {
    as('employee');
    serveList();
    server.use(
      http.post(`${API}/one-on-ones`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'series' } }),
      ),
    );
    const { user, form } = await openForm();
    await user.click(form.getByText('Every week'));
    await user.type(form.getByLabelText('Date'), '2026-11-02');
    await user.type(form.getByLabelText('Time'), '10:00');
    await user.click(form.getByRole('button', { name: 'Schedule' }));
    expect(
      await form.findByText('You two already have a repeating 1:1. End that one first.'),
    ).toBeInTheDocument();
  });

  it('says how often on its card, and a single one does not', async () => {
    as('employee');
    serveList([summary(1, { repeatWeeks: 1 }), summary(2, { repeatWeeks: 4 }), summary(3)]);
    await renderApp('/one-on-ones');
    const rows = within(await screen.findByRole('list', { name: '1:1 meetings' })).getAllByRole(
      'listitem',
    );
    expect(rows[0]).toHaveTextContent('Every week');
    expect(rows[1]).toHaveTextContent('Every 4 weeks');
    expect(rows[2]).not.toHaveTextContent('Every');
  });
});

describe('free times', () => {
  const slots = [
    { date: '2030-03-05', startTime: '10:00', endTime: '10:45' },
    { date: '2030-03-06', startTime: '14:30', endTime: '15:15' },
  ];
  function serveFree(
    answer: () => Response | Promise<Response> = () => HttpResponse.json({ slots }),
  ) {
    const asked: unknown[] = [];
    server.use(
      http.get(`${API}/employees/me`, () => HttpResponse.json(own())),
      http.post(`${API}/calendar/find-time`, async ({ request }) => {
        asked.push(await request.json());
        return answer() as never;
      }),
    );
    return asked;
  }

  it('are looked up at once for the two people and the length, and fill in the form', async () => {
    as('manager');
    serveList([], both);
    const asked = serveFree();
    const { user, form } = await openForm();
    await user.selectOptions(form.getByLabelText('With'), EVE.id);
    await user.type(form.getByLabelText('Date'), '2030-03-04');
    await user.click(form.getByRole('button', { name: '45 min' }));
    const find = form.getByRole('button', { name: 'Find a time' });
    await user.click(find);
    const list = await form.findByRole('list', { name: 'Suggested times' });
    expect(asked).toEqual([
      { employeeIds: [ME, EVE.id], from: '2030-03-04', to: '2030-03-10', durationMinutes: 45 },
    ]);
    expect(form.queryByText(/Only the first meeting/)).not.toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: /14:30–15:15/ }));
    expect(form.getByLabelText('Date')).toHaveValue('2030-03-06');
    expect(form.getByLabelText('Time')).toHaveValue('14:30');
    expect(form.queryByRole('list', { name: 'Suggested times' })).not.toBeInTheDocument();
    expect(find).toHaveFocus();
  });

  it('look again for another person, and say what is checked for a series', async () => {
    as('manager');
    serveList([], both);
    const asked = serveFree() as { employeeIds: string[]; from: string }[];
    const { user, form } = await openForm();
    await user.click(form.getByRole('button', { name: 'Find a time' }));
    await form.findByRole('list', { name: 'Suggested times' });
    expect(asked[0]!.employeeIds).toEqual([ME, MIA.id]);
    expect(asked[0]!.from).toMatch(/^\d{4}-\d{2}-\d{2}$/); // no date yet: from today on
    await user.selectOptions(form.getByLabelText('With'), EVE.id);
    await waitFor(() => expect(asked.at(-1)!.employeeIds).toEqual([ME, EVE.id]));
    await user.click(form.getByText('Every week'));
    expect(form.getByText(/Only the first meeting is checked/)).toBeInTheDocument();
  });

  it('say when there is none, and when the search fails', async () => {
    as('employee');
    serveList();
    serveFree(() => HttpResponse.json({ slots: [] }));
    const first = await openForm();
    await first.user.click(first.form.getByRole('button', { name: 'Find a time' }));
    expect(await first.form.findByText(/Nobody is free in this period/)).toBeInTheDocument();
    serveFree(() => errorResponse('FORBIDDEN', 403));
    await first.user.click(first.form.getByRole('button', { name: '60 min' }));
    expect(await first.form.findByText('You are not allowed to do this.')).toBeInTheDocument();
  });

  it('are not offered without a calendar', async () => {
    server.use(...signedInHandlers(userWithPermissions({ 'one_on_one.manage': 'own' })));
    serveList();
    const { form } = await openForm();
    expect(form.queryByRole('button', { name: 'Find a time' })).not.toBeInTheDocument();
  });
});

describe('only this one, or this and all later ones', () => {
  it('is asked for a repeating 1:1 when the time changes', async () => {
    as('employee');
    const m = detail(1, { repeatWeeks: 2 });
    const calls = serveDetail(m);
    await renderApp(`/one-on-ones/${m.id}`);
    expect(await screen.findByText('Every 2 weeks')).toBeInTheDocument();
    const user = userEvent.setup();
    const change = async () => {
      await user.click(screen.getByRole('button', { name: 'Change the time' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Change the time' }));
      await user.clear(dialog.getByLabelText('Time'));
      await user.type(dialog.getByLabelText('Time'), '11:15');
      return dialog;
    };
    const first = await change();
    expect(first.getByRole('radio', { name: 'Only this one' })).toBeChecked();
    await user.click(first.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const second = await change();
    await user.click(second.getByText('This and all later ones'));
    expect(second.getByText(/Later ones go on from the new day/)).toBeInTheDocument();
    await user.click(second.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.mode).toEqual([null, 'following']));
    expect(calls.patch).toEqual([
      { date: '2026-11-02', time: '11:15' },
      { date: '2026-11-02', time: '11:15' },
    ]);
  });

  it('is asked when it is cancelled', async () => {
    as('employee');
    const m = detail(1, { repeatWeeks: 1 });
    const calls = serveDetail(m);
    await renderApp(`/one-on-ones/${m.id}`);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Cancel the meeting' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Cancel this 1:1?' }));
    await user.click(dialog.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.patch).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Cancel the meeting' }));
    const again = within(screen.getByRole('dialog', { name: 'Cancel this 1:1?' }));
    await user.click(again.getByText('This and all later ones'));
    expect(again.getByText(/Later ones disappear/)).toBeInTheDocument();
    await user.click(again.getByRole('button', { name: 'Yes, cancel it' }));
    await waitFor(() => expect(calls.patch).toEqual([{ status: 'cancelled' }]));
    expect(calls.mode).toEqual(['following']);
  });

  it.each([
    ['a single one', { repeatWeeks: null }],
    ['one that took place', { repeatWeeks: 1, status: 'done' }],
  ] as const)('is not asked for %s', async (_label, change) => {
    as('employee');
    const m = detail(1, change);
    serveDetail(m);
    await renderApp(`/one-on-ones/${m.id}`);
    const user = userEvent.setup();
    for (const name of ['Change the time', 'Cancel the meeting']) {
      await user.click(await screen.findByRole('button', { name }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }
  });

  it('says that a series cannot move to a day that has passed, and stays open', async () => {
    as('employee');
    const m = detail(1, { repeatWeeks: 1 });
    serveDetail(m);
    server.use(
      http.patch(`${API}/one-on-ones/${m.id}`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'date', code: 'series_in_past', message: 'In the past' }],
        }),
      ),
    );
    await renderApp(`/one-on-ones/${m.id}`);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Change the time' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Change the time' }));
    await user.click(dialog.getByText('This and all later ones'));
    await user.clear(dialog.getByLabelText('Date'));
    await user.type(dialog.getByLabelText('Date'), '2026-10-01');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(
      await dialog.findByText('A repeating 1:1 cannot move to a day that has passed.'),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('closes without sending when nothing changed', async () => {
    as('employee');
    const m = detail(1, { repeatWeeks: 1 });
    const calls = serveDetail(m);
    await renderApp(`/one-on-ones/${m.id}`);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Change the time' }));
    await user.click(screen.getByText('This and all later ones'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.patch).toEqual([]);
  });

  it('says that the other person was faster, and reads the meeting again', async () => {
    as('employee');
    const m = detail(1, { repeatWeeks: 1 });
    serveDetail(m);
    let reads = 0;
    const request = holdRequest();
    server.use(
      http.get(`${API}/one-on-ones/${m.id}`, () => {
        reads += 1;
        return HttpResponse.json(m);
      }),
      http.patch(`${API}/one-on-ones/${m.id}`, async () => {
        await request.held;
        return errorResponse('CONFLICT', 409, { params: { field: 'changed' } });
      }),
    );
    await renderApp(`/one-on-ones/${m.id}`);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Cancel the meeting' }));
    await user.click(screen.getByText('This and all later ones'));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }));
    await expectDialogLocked(user, 'Keep it');
    const before = reads;
    request.release();
    expect(
      await screen.findByText(
        'The other person has just changed this 1:1. Please look at it again.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(reads).toBeGreaterThan(before));
  });
});

describe('open from last time', () => {
  const earlier = (n: number, o: Partial<EarlierActionItem> = {}): EarlierActionItem => ({
    ...item(n),
    meetingId: uuid(600 + n),
    meetingDate: '2026-10-19',
    ...o,
  });

  it('lists what is still open and ticks it in the meeting it belongs to', async () => {
    as('employee');
    const m = detail(1, {
      fromBefore: [
        earlier(1, { title: 'Send the course list', owner: MIA }),
        earlier(2, { title: 'Book a room', done: true, dueDate: '2026-10-25' }),
      ],
    });
    serveDetail(m);
    const ticked: unknown[] = [];
    server.use(
      http.patch(`${API}/one-on-ones/:id/action-items/:itemId`, async ({ params, request }) => {
        ticked.push({ ...params, body: await request.json() });
        return HttpResponse.json(m);
      }),
    );
    await renderApp(`/one-on-ones/${m.id}`);
    const list = await screen.findByRole('list', { name: 'Open from last time' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Mia Manager · from 19 Oct');
    expect(rows[1]).toHaveTextContent('Dan Dev · from 19 Oct · due 25 Oct');
    expect(within(rows[1]!).getByRole('checkbox')).toBeChecked(); // ticked today: can be undone
    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox', { name: 'Done: Send the course list' }));
    await user.click(screen.getByRole('checkbox', { name: 'Done: Book a room' }));
    await waitFor(() =>
      expect(ticked).toEqual([
        { id: uuid(601), itemId: uuid(901), body: { done: true } },
        { id: uuid(602), itemId: uuid(902), body: { done: false } },
      ]),
    );
  });

  it('shows the refusal of the server, and nothing when nothing is open', async () => {
    as('employee');
    const m = detail(1, { fromBefore: [earlier(1, { owner: DAN })] });
    serveDetail(m);
    server.use(
      http.patch(`${API}/one-on-ones/:id/action-items/:itemId`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'status' } }),
      ),
    );
    const { unmount } = await renderApp(`/one-on-ones/${m.id}`);
    await userEvent.setup().click(await screen.findByRole('checkbox', { name: 'Done: Item 1' }));
    expect(
      await screen.findByText('This meeting was cancelled and can no longer be changed.'),
    ).toBeInTheDocument();
    unmount();
    serveDetail(detail(2));
    await renderApp(`/one-on-ones/${uuid(502)}`);
    await screen.findByRole('heading', { name: '1:1 with Mia Manager' });
    expect(screen.queryByText('Open from last time')).not.toBeInTheDocument();
  });
});

it('speaks German and Bulgarian', async () => {
  const m = detail(1, { repeatWeeks: 2 });
  as('employee');
  serveDetail(m);
  await initTestI18n('de');
  const { unmount } = await renderApp(`/one-on-ones/${m.id}`);
  expect(await screen.findByText('Alle 2 Wochen')).toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Gespräch absagen' }));
  expect(screen.getByRole('radio', { name: 'Dieses und alle späteren' })).toBeInTheDocument();
  unmount();
  await initTestI18n('bg');
  await renderApp(`/one-on-ones/${m.id}`);
  expect(await screen.findByText('На 2 седмици')).toBeInTheDocument();
});
