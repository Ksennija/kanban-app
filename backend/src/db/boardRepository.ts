import { Prisma } from '../generated/prisma/client.js';
import { prisma } from './client.js';

const UNIQUE_CONSTRAINT_ERROR_CODE = 'P2002';
const RECORD_NOT_FOUND_ERROR_CODE = 'P2025';
const FOREIGN_KEY_ERROR_CODE = 'P2003';

// The board of one user, as the frontend holds it: columns with their tasks. What the columns
// must look like is decided by domain/board, not here.
export type BoardRecord = { columns: unknown[]; version: number };

export type SaveBoardResult =
  | { kind: 'saved'; version: number }
  // The board is not the one the caller started from. `current` is what is stored now (null when
  // there is no board at all).
  | { kind: 'conflict'; current: BoardRecord | null }
  | { kind: 'no-user' }; // the user does not exist (any more)

export async function findBoard(userId: string): Promise<BoardRecord | null> {
  const board = await prisma.board.findUnique({ where: { userId } });
  return board === null ? null : { columns: board.columns as unknown[], version: board.version };
}

function isKnownError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

// Stores the user's board if it is still the version the caller started from, and raises the
// version. `baseVersion` 0 means "there is no board yet": it creates it. The check and the write are
// one statement in the database, so of two saves from the same version only one succeeds.
export async function saveBoard(
  userId: string,
  columns: unknown[],
  baseVersion: number,
): Promise<SaveBoardResult> {
  const value = columns as Prisma.InputJsonValue;
  try {
    if (baseVersion === 0) {
      const created = await prisma.board.create({ data: { userId, columns: value } });
      return { kind: 'saved', version: created.version };
    }
    const updated = await prisma.board.update({
      where: { userId, version: baseVersion },
      data: { columns: value, version: { increment: 1 } },
    });
    return { kind: 'saved', version: updated.version };
  } catch (error) {
    if (isKnownError(error, FOREIGN_KEY_ERROR_CODE)) return { kind: 'no-user' };
    if (isKnownError(error, UNIQUE_CONSTRAINT_ERROR_CODE) || isKnownError(error, RECORD_NOT_FOUND_ERROR_CODE)) {
      return { kind: 'conflict', current: await findBoard(userId) };
    }
    throw error;
  }
}
