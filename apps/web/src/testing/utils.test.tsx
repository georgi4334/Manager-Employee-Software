import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createQueryClient } from '@/lib/react-query';
import { settled } from './utils';

/** Changes the document right after an answer, when the page has not heard of it yet: `waitFor` looks just then. */
const answer = (done: (text: string) => void) => () => {
  done('here');
  setImmediate(() => document.body.toggleAttribute('data-changed'));
};

/** Asks for its own data and shows the next step only when it has it, like a page that needs an answer first. */
function Step({ left }: { left: number }) {
  const { data } = useQuery({
    queryKey: ['step', left],
    queryFn: () => new Promise<string>((done) => setTimeout(answer(done), 5)),
  });
  if (!data) return <p>Loading</p>;
  return left === 0 ? <p>All loaded</p> : <Step left={left - 1} />;
}

describe('settled', () => {
  it('waits for the requests that start only after another answer', async () => {
    const client = createQueryClient();
    render(
      <QueryClientProvider client={client}>
        <Step left={3} />
      </QueryClientProvider>,
    );
    await settled(client);
    expect(screen.getByText('All loaded')).toBeInTheDocument();
    expect(client.isFetching()).toBe(0);
  });

  it('is done at once when nothing is loading', async () => {
    const client = createQueryClient();
    await settled(client);
    expect(client.isFetching()).toBe(0);
  });
});
