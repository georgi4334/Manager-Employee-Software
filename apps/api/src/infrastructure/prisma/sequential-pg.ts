import { PrismaPg } from '@prisma/adapter-pg';

type Connection = Awaited<ReturnType<PrismaPg['connect']>>;
type Transaction = Awaited<ReturnType<Connection['startTransaction']>>;

/** Makes each query of a transaction wait for the one before it, whether that one worked or failed. */
export function oneAtATime<T extends Pick<Transaction, 'queryRaw' | 'executeRaw'>>(tx: T): T {
  let last: Promise<unknown> = Promise.resolve();
  const queued = <Q, R>(send: (query: Q) => Promise<R>) => {
    return (query: Q): Promise<R> => {
      const answer = last.then(() => send(query));
      last = answer.catch(() => undefined);
      return answer;
    };
  };
  tx.queryRaw = queued(tx.queryRaw.bind(tx));
  tx.executeRaw = queued(tx.executeRaw.bind(tx));
  return tx;
}

/**
 * The PostgreSQL adapter for every Prisma client of the API. A transaction has one connection, and pg 9 will not take
 * a query while that connection is busy. Prisma sends several at once when it loads more than one relation of a record
 * (`include`); queries that a service starts together it already lines up itself. Outside a transaction every query
 * gets its own connection from the pool.
 */
export class SequentialPg extends PrismaPg {
  override async connect(): Promise<Connection> {
    const connection = await super.connect();
    const start = connection.startTransaction.bind(connection);
    connection.startTransaction = async (isolationLevel) => oneAtATime(await start(isolationLevel));
    return connection;
  }
}
