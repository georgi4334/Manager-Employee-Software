import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createQueryClient } from '@/lib/react-query';
import { settled } from './utils';

type Answer = (text: string) => void;

/** Asks for its own data and shows the next step only when it has it, like a page that needs an answer first. */
function Step({ left, ask }: { left: number; ask: (done: Answer) => void }) {
  const { data } = useQuery({
    queryKey: ['step', left],
    queryFn: () => new Promise<string>((done) => ask(done)),
  });
  if (!data) return <p>Loading</p>;
  return left === 0 ? <p>All loaded</p> : <Step left={left - 1} ask={ask} />;
}

/** Renders steps that wait for each other and says what is on the page once it has settled. */
async function pageAfterSettling(steps: number, ask: (done: Answer) => void) {
  const client = createQueryClient();
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <Step left={steps - 1} ask={ask} />
    </QueryClientProvider>,
  );
  await settled(client);
  const page = screen.getByText(/./).textContent;
  unmount();
  return page;
}

describe('settled', () => {
  it('waits for the requests that start only after another answer', async () => {
    // Changes the document right after an answer, when the page has not heard of it yet: `waitFor` looks just then.
    const ask = (done: Answer) =>
      setTimeout(() => {
        done('here');
        setImmediate(() => document.body.toggleAttribute('data-changed'));
      }, 5);
    expect(await pageAfterSettling(4, ask)).toBe('All loaded');
  });

  it(
    'does so on a busy computer too, where an answer can arrive at any moment',
    { timeout: 20_000 },
    async () => {
      const busy = setInterval(() => {
        const end = performance.now() + 8;
        while (performance.now() < end);
      }, 1);
      const pages: (string | null)[] = [];
      try {
        for (const delay of [0, 1, 2, 0, 1, 2]) {
          pages.push(await pageAfterSettling(12, (done) => setTimeout(() => done('here'), delay)));
        }
      } finally {
        clearInterval(busy);
      }
      expect(pages).toEqual(Array(6).fill('All loaded'));
    },
  );

  it('is done at once when nothing is loading', async () => {
    const client = createQueryClient();
    await settled(client);
    expect(client.isFetching()).toBe(0);
  });
});
