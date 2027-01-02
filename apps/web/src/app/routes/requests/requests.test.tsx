import type { RequestItem, RequestOption } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import { request, uuid } from '@/testing/inbox-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
  userWithRole,
} from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

const EVA = { id: uuid(71), firstName: 'Eva', lastName: 'Martin' };
const OPTIONS: RequestOption[] = [
  { id: uuid(750), key: 'equipment', name: null, goesTo: EVA },
  { id: uuid(752), key: 'certificate', name: null, goesTo: null },
  { id: uuid(753), key: null, name: 'Parking', goesTo: EVA },
];
const mine = (n: number, o: Partial<RequestItem> = {}) =>
  request(n, { canDecide: false, canWithdraw: true, ...o });

function serve({
  mine: own = [],
  handle = [],
  options = OPTIONS,
  total,
}: {
  mine?: RequestItem[];
  handle?: RequestItem[];
  options?: RequestOption[];
  total?: number;
}) {
  const calls = { list: [] as string[], post: [] as unknown[], step: [] as [string, unknown][] };
  server.use(
    http.get(`${API}/requests`, ({ request: { url } }) => {
      const query = new URL(url).searchParams;
      calls.list.push(`${query.get('box')}:${query.get('page')}`);
      const items = query.get('box') === 'handle' ? handle : own;
      return HttpResponse.json({
        items,
        total: total ?? items.length,
        page: Number(query.get('page')),
        pageSize: 25,
      });
    }),
    http.get(`${API}/requests/options`, () => HttpResponse.json({ items: options })),
    http.post(`${API}/requests`, async ({ request: sent }) => {
      calls.post.push(await sent.json());
      return HttpResponse.json(mine(9), { status: 201 });
    }),
    http.post(`${API}/requests/:id/:step`, async ({ request: sent, params }) => {
      const body = await sent.text();
      calls.step.push([`${params.id}/${params.step}`, body ? JSON.parse(body) : null]);
      return HttpResponse.json(mine(9));
    }),
  );
  return calls;
}
const list = (name: string) => within(screen.getByRole('main')).findByRole('list', { name });
const tab = (name: string) => within(screen.getByRole('main')).getByRole('button', { name });

beforeEach(async () => {
  await initTestI18n();
  server.use(...signedInHandlers(userWithRole('employee')));
});

describe('my requests', () => {
  it('shows kind, text, who has it and the status, and takes one back', async () => {
    const calls = serve({
      mine: [
        mine(1),
        mine(2, { handler: null, kind: { id: uuid(752), key: 'certificate', name: null } }),
      ],
    });
    await renderApp('/requests');
    const [first, second] = within(await list('My requests')).getAllByRole('listitem');
    expect(first).toHaveTextContent('Equipment');
    expect(first).toHaveTextContent('A monitor 1');
    expect(first).toHaveTextContent('With Eva Martin');
    expect(first).toHaveTextContent('Waiting');
    expect(second).toHaveTextContent('Certificate');
    expect(second).toHaveTextContent('With HR');
    await userEvent.click(within(first!).getByRole('button', { name: 'Take back: Equipment' }));
    expect(await screen.findByText('Request taken back')).toBeInTheDocument();
    expect(calls.step).toEqual([[`${uuid(701)}/withdraw`, null]]);
  });

  it('shows the answer with the name, and no buttons once it is settled', async () => {
    serve({
      mine: [
        mine(1, { status: 'declined', answer: 'No budget', decidedBy: EVA, canWithdraw: false }),
        mine(2, { status: 'done', answer: 'On your desk', canWithdraw: false }),
      ],
    });
    await renderApp('/requests');
    const cards = within(await list('My requests')).getAllByRole('listitem');
    expect(cards[0]).toHaveTextContent('Declined');
    expect(cards[0]).toHaveTextContent('Eva Martin: No budget');
    // whoever answered was erased since
    expect(cards[1]).toHaveTextContent('Answer: On your desk');
    expect(screen.queryByRole('button', { name: /Take back/ })).not.toBeInTheDocument();
    expect(cards[1]).not.toHaveTextContent('With');
  });

  it('says so when there are none, and when they cannot be loaded', async () => {
    serve({});
    const { unmount } = await renderApp('/requests');
    expect(screen.getByText('You have no requests yet.')).toBeInTheDocument();
    unmount();
    server.use(http.get(`${API}/requests`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp('/requests');
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
  });

  it('turns pages, and starts at the first one in the other list', async () => {
    const calls = serve({ mine: [mine(1)], handle: [request(2)], total: 30 });
    await renderApp('/requests');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    expect(calls.list).toContain('mine:2');
    await userEvent.click(tab('To handle'));
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();
    expect(calls.list).not.toContain('handle:2');
  });

  it('goes back to the last page that is left', async () => {
    const calls = serve({ mine: [mine(1)], total: 26 });
    await renderApp('/requests');
    server.use(
      http.get(`${API}/requests`, ({ request: { url } }) => {
        const page = Number(new URL(url).searchParams.get('page'));
        calls.list.push(`later:${page}`);
        return HttpResponse.json({
          items: page === 1 ? [mine(1)] : [],
          total: 25,
          page,
          pageSize: 25,
        });
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(calls.list).toContain('later:2'));
    expect(await screen.findByText(/^Page 1 of/)).toBeInTheDocument();
    expect(await list('My requests')).toBeInTheDocument();
  });
});

describe('a new request', () => {
  const open = async () => {
    await renderApp('/requests?new=1');
    return within(await screen.findByRole('dialog', { name: 'New request' }));
  };

  it('says where it goes, sends it and shows my requests', async () => {
    const calls = serve({});
    const { router } = await renderApp('/requests?tab=handle');
    await userEvent.click(screen.getByRole('button', { name: 'New request' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'New request' }));
    await userEvent.click(await dialog.findByRole('button', { name: 'Certificate' }));
    expect(dialog.getByText('Goes to HR')).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Parking' }));
    expect(dialog.getByText('Goes to Eva Martin')).toBeInTheDocument();
    expect(dialog.getByText('Please do not write about your health.')).toBeInTheDocument();
    // picking a kind leads straight to the text
    await userEvent.keyboard(' A space ');
    await userEvent.click(dialog.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Request sent')).toBeInTheDocument();
    expect(calls.post).toEqual([{ kindId: uuid(753), body: 'A space' }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(router.state.location.search).toBe('');
  });

  it('asks for what is missing and sends nothing', async () => {
    const calls = serve({});
    const dialog = await open();
    await userEvent.click(await dialog.findByRole('button', { name: 'Send' }));
    expect(await dialog.findAllByText('This field is required.')).toHaveLength(2);
    expect(calls.post).toEqual([]);
  });

  it('explains a kind that was switched off meanwhile and keeps the text', async () => {
    serve({});
    server.use(
      http.post(`${API}/requests`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'kindId', code: 'unknown_kind', message: 'x' }],
        }),
      ),
    );
    const dialog = await open();
    await userEvent.click(await dialog.findByRole('button', { name: 'Equipment' }));
    await userEvent.type(dialog.getByLabelText('Details'), 'A monitor');
    await userEvent.click(dialog.getByRole('button', { name: 'Send' }));
    expect(await dialog.findByText(/You can no longer ask for this/)).toBeInTheDocument();
    expect(dialog.getByLabelText('Details')).toHaveValue('A monitor');
  });

  it('cannot be closed while it is sending', async () => {
    serve({});
    const sending = holdRequest();
    server.use(
      http.post(`${API}/requests`, async () => {
        await sending.held;
        return HttpResponse.json(mine(9), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    const dialog = await open();
    await user.click(await dialog.findByRole('button', { name: 'Equipment' }));
    await user.keyboard('A monitor');
    await user.click(dialog.getByRole('button', { name: 'Send' }));
    await expectDialogLocked(user, 'Cancel');
    sending.release();
    expect(await screen.findByText('Request sent')).toBeInTheDocument();
  });

  it('says so when every kind is off', async () => {
    serve({ options: [] });
    const dialog = await open();
    expect(
      await dialog.findByText('There is nothing to ask for at the moment.'),
    ).toBeInTheDocument();
  });

  it('is not offered without the permission, also not by its address', async () => {
    server.use(...signedInHandlers(userWithPermissions({})));
    serve({});
    await renderApp('/requests?new=1');
    expect(screen.queryByRole('button', { name: 'New request' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('requests to handle', () => {
  const approved = request(2, { status: 'approved', canDecide: false, canFinish: true });

  it('approves with an answer or without one', async () => {
    const calls = serve({ handle: [request(1)] });
    await renderApp('/requests?tab=handle');
    const card = within(await list('To handle')).getByRole('listitem');
    expect(card).toHaveTextContent('Dan Dev');
    expect(card).toHaveTextContent('Equipment');
    for (const answer of ['', 'On Monday']) {
      await userEvent.click(
        within(card).getByRole('button', { name: 'Approve: Dan Dev, Equipment' }),
      );
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Approve the request of Dan Dev' }),
      );
      if (answer) await userEvent.type(dialog.getByLabelText('Your answer (optional)'), answer);
      await userEvent.click(dialog.getByRole('button', { name: 'Approve' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }
    expect(screen.getByText('Approved for Dan Dev')).toBeInTheDocument();
    expect(calls.step).toEqual([
      [`${uuid(701)}/decide`, { decision: 'approved', answer: null }],
      [`${uuid(701)}/decide`, { decision: 'approved', answer: 'On Monday' }],
    ]);
  });

  it('declines only with an answer', async () => {
    const calls = serve({ handle: [request(1)] });
    await renderApp('/requests?tab=handle');
    await userEvent.click(screen.getByRole('button', { name: 'Decline: Dan Dev, Equipment' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Decline the request of Dan Dev' }),
    );
    expect(dialog.getByText('A monitor 1')).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Decline' }));
    expect(await dialog.findByText('This field is required.')).toBeInTheDocument();
    expect(calls.step).toEqual([]);
    await userEvent.type(dialog.getByLabelText('Your answer'), 'No budget');
    await userEvent.click(dialog.getByRole('button', { name: 'Decline' }));
    expect(await screen.findByText('Declined for Dan Dev')).toBeInTheDocument();
    expect(calls.step).toEqual([
      [`${uuid(701)}/decide`, { decision: 'declined', answer: 'No budget' }],
    ]);
  });

  it('marks an approved one as done', async () => {
    const calls = serve({ handle: [approved] });
    await renderApp('/requests?tab=handle');
    expect(screen.queryByRole('button', { name: /^Approve/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark done: Dan Dev, Equipment' }));
    expect(await screen.findByText('Done for Dan Dev')).toBeInTheDocument();
    expect(calls.step).toEqual([[`${uuid(702)}/done`, null]]);
  });

  it.each([
    ['says that it is done', true, 'Done for Dan Dev'],
    ['says so when somebody was faster', false, /has changed in the meantime/],
  ])('%s, although the card is gone by then', async (_what, works, text) => {
    const handle = [approved];
    serve({ handle });
    server.use(
      http.post(`${API}/requests/:id/done`, () => {
        handle.length = 0;
        return works
          ? HttpResponse.json(approved)
          : errorResponse('CONFLICT', 409, { params: { field: 'status' } });
      }),
    );
    await renderApp('/requests?tab=handle');
    await userEvent.click(screen.getByRole('button', { name: /^Mark done/ }));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Mark done/ })).not.toBeInTheDocument();
  });

  it('shows everybody the list, with its count in the menu', async () => {
    serve({ handle: [request(1), approved] });
    await renderApp('/requests');
    expect(tab('To handle')).toBeInTheDocument();
    const menu = within(screen.getByRole('navigation', { name: 'Main navigation' }));
    expect(await menu.findByRole('link', { name: /To handle.*2/ })).toBeInTheDocument();
  });
});
