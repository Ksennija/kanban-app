import { type BoardColumn, type BoardRejection, validateBoard } from '../domain/board/validateBoard.js';
import { findBoard, saveBoard } from '../db/boardRepository.js';
import { findUserById } from '../db/userRepository.js';

export type LoadBoardResult =
  | { kind: 'board'; columns: BoardColumn[] }
  | { kind: 'no-board' }
  | { kind: 'no-user' };

export type ReplaceBoardResult =
  | { kind: 'saved'; columns: BoardColumn[] }
  | { kind: 'invalid'; reason: BoardRejection }
  | { kind: 'no-user' };

// The user's saved board. A board in the database was checked when it was saved.
export async function loadBoard(userId: string): Promise<LoadBoardResult> {
  if ((await findUserById(userId)) === null) return { kind: 'no-user' };
  const columns = await findBoard(userId);
  return columns === null ? { kind: 'no-board' } : { kind: 'board', columns: columns as BoardColumn[] };
}

// Checks the board a browser sent and, when it is valid, replaces the user's board with the clean copy.
export async function replaceBoard(userId: string, input: unknown): Promise<ReplaceBoardResult> {
  const checked = validateBoard(input);
  if (!checked.ok) return { kind: 'invalid', reason: checked.reason };
  const saved = await saveBoard(userId, checked.columns);
  return saved === 'no-user' ? { kind: 'no-user' } : { kind: 'saved', columns: checked.columns };
}
