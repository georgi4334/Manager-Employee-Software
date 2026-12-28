import { Prisma } from '../../generated/prisma/client.js';
import { AppException } from './app-exception.js';

export const notFound = (what: string) =>
  new AppException('NOT_FOUND', { message: `${what} not found` });
export const forbidden = (message: string) => new AppException('FORBIDDEN', { message });
export const conflict = (field: string, message: string) =>
  new AppException('CONFLICT', { message, params: { field } });
export const invalid = (path: string, code: string, message: string) =>
  new AppException('VALIDATION_FAILED', { details: [{ path, code, message }] });

/** A unique-constraint clash as a conflict that names the field; anything else passes through. */
export async function guardUnique<T>(run: () => Promise<T>, field: string): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict(field, `The ${field} is already in use`);
    }
    throw error;
  }
}

/** Deleting a row that others still point to (foreign key) as a conflict; anything else passes through. */
export async function guardReferenced<T>(
  run: () => Promise<T>,
  field: string,
  message: string,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw conflict(field, message);
    }
    throw error;
  }
}
