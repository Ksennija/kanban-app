import { Prisma } from '../generated/prisma/client.js';
import { prisma } from './client.js';

// The board of one user, as the frontend holds it: columns with their tasks. What the columns
// must look like is decided by domain/board, not here.
export async function findBoard(userId: string): Promise<unknown[] | null> {
  const board = await prisma.board.findUnique({ where: { userId } });
  return board === null ? null : (board.columns as unknown[]);
}

// Creates the user's board or replaces it. Fails when the user does not exist.
export async function saveBoard(userId: string, columns: unknown[]): Promise<void> {
  const value = columns as Prisma.InputJsonValue;
  await prisma.board.upsert({
    where: { userId },
    create: { userId, columns: value },
    update: { columns: value },
  });
}
