import type { RequestKindKey, RequestStatus } from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

interface DemoRequest {
  /** `admin` or a position in the list of the others. */
  from: 'admin' | number;
  kind: RequestKindKey;
  body: string;
  daysAgo: number;
  status: RequestStatus;
  answer?: string;
}

export const DEMO_REQUESTS: readonly DemoRequest[] = [
  {
    from: 'admin',
    kind: 'equipment',
    body: 'A second monitor for the meeting room, please.',
    daysAgo: 1,
    status: 'waiting',
  },
  {
    from: 'admin',
    kind: 'certificate',
    body: 'A certificate of employment for my bank, in English.',
    daysAgo: 24,
    status: 'done',
    answer: 'It is ready. You can pick it up at the front desk.',
  },
  {
    from: 0,
    kind: 'certificate',
    body: 'I need a certificate of employment for a new flat.',
    daysAgo: 2,
    status: 'waiting',
  },
  {
    from: 1,
    kind: 'certificate',
    body: 'A certificate with my start date, for the kindergarten.',
    daysAgo: 4,
    status: 'approved',
    answer: 'You will get it on Friday.',
  },
  {
    from: 2,
    kind: 'equipment',
    body: 'My headset is broken. Can I have a new one?',
    daysAgo: 1,
    status: 'waiting',
  },
  {
    from: 3,
    kind: 'access',
    body: 'Access to the shared design files.',
    daysAgo: 9,
    status: 'done',
  },
  {
    from: 4,
    kind: 'equipment',
    body: 'A standing desk for my place at the window.',
    daysAgo: 12,
    status: 'declined',
    answer: 'There is no budget for it this quarter. Please ask again in spring.',
  },
  {
    from: 5,
    kind: 'access',
    body: 'Access to the old shop system.',
    daysAgo: 15,
    status: 'withdrawn',
  },
];

/** Requests in every state for the demo workspace (docs/adr/0055-simple-requests.md); nothing when there are some. */
export async function seedDemoRequests(
  tx: TenantTx,
  options: {
    people: readonly { id: string; managerId: string | null }[];
    admin: string | undefined;
  },
  now = new Date(),
): Promise<number> {
  const { people, admin } = options;
  if ((await tx.request.count()) > 0) return 0;
  const kinds = new Map(
    (await tx.requestKind.findMany({ where: { key: { not: null } } })).map((k) => [k.key, k]),
  );
  const others = people.filter((person) => person.id !== admin);

  let added = 0;
  for (const demo of DEMO_REQUESTS) {
    const sender =
      demo.from === 'admin' ? people.find((person) => person.id === admin) : others[demo.from];
    const kind = kinds.get(demo.kind);
    if (!sender || !kind) continue;
    const handler = kind.handler === 'manager' ? sender.managerId : null;
    const decider = handler ?? (admin !== sender.id ? admin : others[0]?.id) ?? null;
    const at = (day: number) => new Date(now.getTime() - day * 86_400_000);
    const decided = demo.status !== 'waiting' && demo.status !== 'withdrawn';
    const open = demo.status === 'waiting' || demo.status === 'approved';
    await tx.request.create({
      data: {
        employeeId: sender.id,
        kindId: kind.id,
        body: demo.body,
        status: demo.status,
        handlerEmployeeId: handler,
        answer: demo.answer ?? null,
        createdAt: at(demo.daysAgo),
        decidedByEmployeeId: decided ? decider : null,
        decidedAt: decided ? at(demo.daysAgo - 0.5) : null,
        closedAt: open ? null : at(demo.daysAgo - 1),
      },
    });
    added++;
  }
  return added;
}
