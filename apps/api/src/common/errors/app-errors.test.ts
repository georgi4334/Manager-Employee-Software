import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import { guardReferenced, guardUnique } from './app-errors.js';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('boom', { code, clientVersion: 'test' });

describe('guardReferenced', () => {
  const remove = (error?: unknown) =>
    guardReferenced(
      () => (error ? Promise.reject(error as Error) : Promise.resolve('gone')),
      'time_logged',
      'Time has been logged on this task',
    );

  it('gives the result back when nothing points to the row', async () => {
    await expect(remove()).resolves.toBe('gone');
  });

  it('turns a refused foreign key into a conflict that names the field', async () => {
    await expect(remove(prismaError('P2003'))).rejects.toMatchObject({
      code: 'CONFLICT',
      params: { field: 'time_logged' },
    });
  });

  it('passes every other error through', async () => {
    for (const error of [prismaError('P2025'), prismaError('P2002'), new Error('down')]) {
      await expect(remove(error)).rejects.toBe(error);
    }
  });
});

describe('guardUnique', () => {
  it('names the field of a duplicate and passes a refused foreign key through', async () => {
    await expect(
      guardUnique(() => Promise.reject(prismaError('P2002')), 'name'),
    ).rejects.toMatchObject({ code: 'CONFLICT', params: { field: 'name' } });
    const other = prismaError('P2003');
    await expect(guardUnique(() => Promise.reject(other), 'name')).rejects.toBe(other);
  });
});
