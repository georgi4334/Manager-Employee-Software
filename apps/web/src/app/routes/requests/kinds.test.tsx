import type { RequestKind } from '@intime/contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import { uuid } from '@/testing/inbox-fixtures';
import { API, errorResponse, server, signedInHandlers, userWithRole } from '@/testing/server';
import { renderApp } from '@/testing/utils';

const DAN = { id: uuid(70), firstName: 'Dan', lastName: 'Dev' };
const KINDS: RequestKind[] = [
  {
    id: uuid(750),
    key: 'equipment',
    name: null,
    handler: 'manager',
    handlerEmployee: null,
    isActive: true,
  },
  {
    id: uuid(753),
    key: null,
    name: 'Parking',
    handler: 'person',
    handlerEmployee: DAN,
    isActive: false,
  },
];

function serve() {
  const calls = { post: [] as unknown[], put: [] as [string, unknown][] };
  server.use(
    http.get(`${API}/requests/kinds`, () => HttpResponse.json({ items: KINDS })),
    http.get(`${API}/org/chart`, () =>
      HttpResponse.json({
        nodes: [
          {
            ...DAN,
            managerId: null,
            departmentId: null,
            departmentName: null,
            position: null,
            email: null,
          },
        ],
      }),
    ),
    http.post(`${API}/requests/kinds`, async ({ request }) => {
      calls.post.push(await request.json());
      return HttpResponse.json(KINDS[1], { status: 201 });
    }),
    http.put(`${API}/requests/kinds/:id`, async ({ request, params }) => {
      calls.put.push([String(params.id), await request.json()]);
      return HttpResponse.json(KINDS[0]);
    }),
  );
  return calls;
}

beforeEach(async () => {
  await initTestI18n();
  server.use(...signedInHandlers(userWithRole('hr')));
});

describe('kinds of requests', () => {
  it('lists each kind with who takes care of it, and switches them off and on', async () => {
    const calls = serve();
    await renderApp('/requests?tab=kinds');
    const rows = within(
      within(screen.getByRole('main')).getByRole('list', { name: 'Kinds' }),
    ).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('EquipmentGoes to: Manager');
    expect(rows[1]).toHaveTextContent('ParkingGoes to: Dan DevSwitch on');
    await userEvent.click(screen.getByRole('button', { name: 'Switch off Equipment' }));
    expect(await screen.findByText('Equipment is off')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Switch on Parking' }));
    expect(await screen.findByText('Parking is on')).toBeInTheDocument();
    expect(calls.put).toEqual([
      [uuid(750), { name: null, handler: 'manager', handlerEmployeeId: null, isActive: false }],
      [
        uuid(753),
        { name: 'Parking', handler: 'person', handlerEmployeeId: DAN.id, isActive: true },
      ],
    ]);
  });

  it('adds a kind that goes to one person', async () => {
    const calls = serve();
    await renderApp('/requests?tab=kinds');
    await userEvent.click(screen.getByRole('button', { name: 'Add a kind' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add a kind' }));
    await userEvent.click(dialog.getByRole('radio', { name: 'A person' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Add' }));
    expect(await dialog.findAllByText('This field is required.')).toHaveLength(2);
    expect(calls.post).toEqual([]);
    await userEvent.type(dialog.getByLabelText('Name'), 'Business cards');
    await userEvent.selectOptions(dialog.getByLabelText('Person'), 'Dan Dev');
    await userEvent.click(dialog.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(calls.post).toEqual([
      { name: 'Business cards', handler: 'person', handlerEmployeeId: DAN.id },
    ]);
  });

  it('edits a kind: the chosen person is there, and a switched-off one stays off', async () => {
    const calls = serve();
    await renderApp('/requests?tab=kinds');
    await userEvent.click(screen.getByRole('button', { name: 'Edit Parking' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit kind' }));
    expect(await dialog.findByLabelText('Person')).toHaveDisplayValue('Dan Dev');
    await userEvent.click(dialog.getByRole('radio', { name: 'HR' }));
    expect(dialog.queryByLabelText('Person')).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(calls.put).toEqual([
      [uuid(753), { name: 'Parking', handler: 'hr', handlerEmployeeId: null, isActive: false }],
    ]);
  });

  it('a built-in kind may stay without a name of its own', async () => {
    const calls = serve();
    await renderApp('/requests?tab=kinds');
    await userEvent.click(screen.getByRole('button', { name: 'Edit Equipment' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit kind' }));
    expect(dialog.getByLabelText('Name')).toHaveAttribute('placeholder', 'Equipment');
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(calls.put[0]?.[1]).toMatchObject({ name: null });
  });

  it.each([
    ['name', /already a kind with this name/],
    ['limit', /already 30 kinds/],
  ])('explains a conflict on %s', async (field, text) => {
    serve();
    server.use(
      http.post(`${API}/requests/kinds`, () =>
        errorResponse('CONFLICT', 409, { params: { field } }),
      ),
    );
    await renderApp('/requests?tab=kinds');
    await userEvent.click(screen.getByRole('button', { name: 'Add a kind' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add a kind' }));
    await userEvent.type(dialog.getByLabelText('Name'), 'Parking');
    await userEvent.click(dialog.getByRole('button', { name: 'Add' }));
    expect(await dialog.findByText(text)).toBeInTheDocument();
  });

  it.each(['employee', 'manager'] as const)('a %s does not see the tab', async (role) => {
    server.use(...signedInHandlers(userWithRole(role)));
    await renderApp('/requests?tab=kinds');
    const main = within(screen.getByRole('main'));
    expect(main.queryByRole('button', { name: 'Kinds' })).not.toBeInTheDocument();
    expect(main.getByRole('button', { name: 'My requests', pressed: true })).toBeInTheDocument();
  });
});
