import type { RequestItem } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import { request, uuid } from '@/testing/inbox-fixtures';
import { API, errorResponse, server, signedInHandlers, userWithRole } from '@/testing/server';
import { renderApp } from '@/testing/utils';

/** Requests in "Waiting for me" (docs/adr/0055-simple-requests.md). */
function serve(first: RequestItem[]) {
  let items = first;
  const steps: unknown[] = [];
  server.use(
    http.get(`${API}/requests`, ({ request: { url } }) => {
      expect(new URL(url).searchParams.get('box')).toBe('handle');
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 25 });
    }),
    http.post(`${API}/requests/:id/decide`, async ({ request: sent }) => {
      const body = (await sent.json()) as { decision: string };
      steps.push(body);
      items =
        body.decision === 'approved'
          ? [request(1, { status: 'approved', canDecide: false, canFinish: true })]
          : [];
      return HttpResponse.json(first[0]);
    }),
    http.post(`${API}/requests/:id/done`, ({ params }) => {
      steps.push(params.id);
      items = [];
      return HttpResponse.json(first[0]);
    }),
  );
  return steps;
}
const main = () => within(screen.getByRole('main'));

beforeEach(async () => {
  await initTestI18n();
  // whom a kind names needs no permission
  server.use(...signedInHandlers(userWithRole('employee')));
});

describe('requests in Waiting for me', () => {
  it('approves with one tap, keeps it until it is done, and counts it', async () => {
    const steps = serve([request(1)]);
    await renderApp('/inbox');
    expect(main().getByRole('button', { name: 'Requests 1' })).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Open Requests › To handle' })).toHaveAttribute(
      'href',
      '/requests?tab=handle',
    );
    const row = within(main().getByRole('list', { name: /Requests/ })).getByRole('listitem');
    expect(row).toHaveTextContent('Dan Dev · Equipment');
    expect(row).toHaveTextContent('A monitor 1');
    await userEvent.click(main().getByRole('button', { name: 'Approve the request of Dan Dev' }));
    await userEvent.click(
      await main().findByRole('button', { name: 'Mark the request of Dan Dev as done' }),
    );
    expect(await main().findByText('Nothing is waiting for you. Well done.')).toBeInTheDocument();
    expect(steps).toEqual([{ decision: 'approved' }, uuid(701)]);
  });

  it('declines only with an answer', async () => {
    const steps = serve([request(1)]);
    await renderApp('/inbox');
    await userEvent.click(main().getByRole('button', { name: 'Decline the request of Dan Dev' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Decline the request of Dan Dev' }),
    );
    await userEvent.type(dialog.getByLabelText('Your answer'), 'No budget');
    await userEvent.click(dialog.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(steps).toEqual([{ decision: 'declined', answer: 'No budget' }]));
    expect(await main().findByText('Nothing is waiting for you. Well done.')).toBeInTheDocument();
  });

  /** Somebody else settled it: every step is refused and the request is gone from the next list. */
  function somebodyWasFaster(first: RequestItem) {
    let items = [first];
    server.use(
      http.get(`${API}/requests`, () =>
        HttpResponse.json({ items, total: items.length, page: 1, pageSize: 25 }),
      ),
      http.post(`${API}/requests/:id/:step`, () => {
        items = [];
        return errorResponse('CONFLICT', 409, { params: { field: 'status' } });
      }),
    );
  }

  it.each([
    ['Approve the request of Dan Dev', request(1)],
    [
      'Mark the request of Dan Dev as done',
      request(1, { status: 'approved', canDecide: false, canFinish: true }),
    ],
  ])('says so when somebody was faster, although the row is gone: %s', async (name, item) => {
    somebodyWasFaster(item);
    await renderApp('/inbox');
    await userEvent.click(main().getByRole('button', { name }));
    expect(await main().findByText('Nothing is waiting for you. Well done.')).toBeInTheDocument();
    expect(await screen.findByText(/has changed in the meantime/)).toBeInTheDocument();
  });

  it('keeps the answer and says why when somebody was faster than a refusal', async () => {
    somebodyWasFaster(request(1));
    await renderApp('/inbox');
    await userEvent.click(main().getByRole('button', { name: 'Decline the request of Dan Dev' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Decline the request of Dan Dev' }),
    );
    await userEvent.type(dialog.getByLabelText('Your answer'), 'No budget');
    await userEvent.click(dialog.getByRole('button', { name: 'Decline' }));
    expect(await dialog.findByText(/has changed in the meantime/)).toBeInTheDocument();
    expect(dialog.getByLabelText('Your answer')).toHaveValue('No budget');
  });
});
