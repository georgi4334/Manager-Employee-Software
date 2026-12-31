import { oneAtATime } from './sequential-pg.js';

type Fake = Parameters<typeof oneAtATime>[0];
const query = (sql: string) => ({ sql, args: [], argTypes: [] });

/** A connection that takes 5 ms per query, notes what it does and fails on "broken". */
function connection() {
  const log: string[] = [];
  const run = async <R>(sql: string, answer: R): Promise<R> => {
    log.push(`start ${sql}`);
    await new Promise((done) => setTimeout(done, 5));
    log.push(`end ${sql}`);
    if (sql === 'broken') throw new Error('broken');
    return answer;
  };
  const tx: Fake = {
    queryRaw: ({ sql }) => run(sql, { columnNames: [sql], columnTypes: [], rows: [] }),
    executeRaw: ({ sql }) => run(sql, sql.length),
  };
  return { log, tx: oneAtATime(tx) };
}

describe('oneAtATime', () => {
  it('sends the next query only when the one before is done, in order, with its own answer', async () => {
    const { tx, log } = connection();
    const [first, count, last] = await Promise.all([
      tx.queryRaw(query('a')),
      tx.executeRaw(query('bbb')),
      tx.queryRaw(query('c')),
    ]);
    expect(log).toEqual(['start a', 'end a', 'start bbb', 'end bbb', 'start c', 'end c']);
    expect([first.columnNames, count, last.columnNames]).toEqual([['a'], 3, ['c']]);
  });

  it('gives a failure to its own caller only and goes on, so a rollback still gets through', async () => {
    const { tx, log } = connection();
    const answers = await Promise.allSettled([
      tx.executeRaw(query('broken')),
      tx.executeRaw(query('ROLLBACK')),
    ]);
    expect(answers).toEqual([
      { status: 'rejected', reason: new Error('broken') },
      { status: 'fulfilled', value: 8 },
    ]);
    expect(log).toEqual(['start broken', 'end broken', 'start ROLLBACK', 'end ROLLBACK']);
  });

  it('does not let one transaction wait for another', async () => {
    const [one, two] = [connection(), connection()];
    const running = [one.tx.executeRaw(query('a')), two.tx.executeRaw(query('b'))];
    await Promise.resolve();
    expect([one.log, two.log]).toEqual([['start a'], ['start b']]);
    await Promise.all(running);
  });
});
