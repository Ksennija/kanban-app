import { Prisma } from '../generated/prisma/client.js';
import { prisma } from './client.js';

const FOREIGN_KEY_ERROR_CODE = 'P2003';

export type SaveBoardResult = 'saved' | 'no-user';

// The board of one user, as the frontend holds it: columns with their tasks. What the columns
// must look like is decided by domain/board, not here.
export async function findBoard(userId: string): Promise<unknown[] | null> {
  const board = await prisma.board.findUnique({ where: { userId } });
  return board === null ? null : (board.columns as unknown[]);
}

// Creates the user's board or replaces it. 'no-user' when the user does not exist (any more).
export async function saveBoard(userId: string, columns: unknown[]): Promise<SaveBoardResult> {
  const value = columns as Prisma.InputJsonValue;
  try {
    await prisma.board.upsert({
      where: { userId },
      create: { userId, columns: value },
      update: { columns: value },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === FOREIGN_KEY_ERROR_CODE
    ) {
      return 'no-user';
    }
    throw error;
  }
  return 'saved';
}
