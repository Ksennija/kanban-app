import { type BoardColumn, type BoardRejection, validateBoard } from '../domain/board/validateBoard.js';
import { findBoard, saveBoard } from '../db/boardRepository.js';
import { findUserById } from '../db/userRepository.js';

export type LoadBoardResult =
  | { kind: 'board'; columns: BoardColumn[]; version: number }
  | { kind: 'no-board' }
  | { kind: 'no-user' };

export type ReplaceBoardResult =
  | { kind: 'saved'; columns: BoardColumn[]; version: number }
  // The board was changed since the caller's copy. `current` is the stored board (null: none).
  | { kind: 'conflict'; current: { columns: BoardColumn[]; version: number } | null }
  | { kind: 'invalid'; reason: BoardRejection | 'invalid-base-version' }
  | { kind: 'no-user' };

// The user's saved board and its version. A board in the database was checked when it was saved.
export async function loadBoard(userId: string): Promise<LoadBoardResult> {
  if ((await findUserById(userId)) === null) return { kind: 'no-user' };
  const board = await findBoard(userId);
  if (board === null) return { kind: 'no-board' };
  return { kind: 'board', columns: board.columns as BoardColumn[], version: board.version };
}

// Checks the board a browser sent and the version it started from (0: it had no board). When both
// are valid and the board has not been changed since, replaces the user's board with the clean copy.
export async function replaceBoard(
  userId: string,
  input: unknown,
  baseVersion: unknown,
): Promise<ReplaceBoardResult> {
  const checked = validateBoard(input);
  if (!checked.ok) return { kind: 'invalid', reason: checked.reason };
  if (typeof baseVersion !== 'number' || !Number.isInteger(baseVersion) || baseVersion < 0) {
    return { kind: 'invalid', reason: 'invalid-base-version' };
  }
  const saved = await saveBoard(userId, checked.columns, baseVersion);
  if (saved.kind === 'no-user') return { kind: 'no-user' };
  if (saved.kind === 'conflict') {
    return {
      kind: 'conflict',
      current:
        saved.current === null
          ? null
          : { columns: saved.current.columns as BoardColumn[], version: saved.current.version },
    };
  }
  return { kind: 'saved', columns: checked.columns, version: saved.version };
}
