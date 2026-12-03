import type { ColumnType } from '../types/kanban';
import { apiFetch } from './http';

// What reading the signed-in user's board can end in. Nothing here throws: the caller decides what
// to show for each outcome.
export type LoadBoardResult =
  | { kind: 'board'; columns: ColumnType[] }
  | { kind: 'none' } // the user has no saved board yet (404)
  | { kind: 'signed-out' } // the session ended (401)
  | { kind: 'failed' }; // the server or the network failed; trying again may work

// What saving can end in.
export type SaveBoardResult =
  | { kind: 'saved' }
  | { kind: 'rejected' } // the server refused this board (400 or 413); sending it again cannot work
  | { kind: 'signed-out' } // the session ended (401)
  | { kind: 'failed' }; // the server or the network failed; trying again may work

export async function getBoard(): Promise<LoadBoardResult> {
  try {
    const res = await apiFetch('/api/board');
    if (res.status === 404) return { kind: 'none' };
    if (res.status === 401) return { kind: 'signed-out' };
    if (!res.ok) return { kind: 'failed' };
    const body = await res.json();
    if (!Array.isArray(body?.columns)) return { kind: 'failed' };
    return { kind: 'board', columns: body.columns as ColumnType[] };
  } catch {
    return { kind: 'failed' };
  }
}

// Browsers refuse a keepalive request with a body of about 64 kb or more.
const KEEPALIVE_MAX_BODY = 60_000;

export type SaveBoardOptions = {
  // The request is allowed to finish after the page has closed. Used when the tab is being hidden.
  keepalive?: boolean;
};

export async function saveBoard(
  columns: ColumnType[],
  options: SaveBoardOptions = {},
): Promise<SaveBoardResult> {
  try {
    const body = JSON.stringify({ columns });
    const res = await apiFetch('/api/board', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body,
      ...(options.keepalive && body.length < KEEPALIVE_MAX_BODY ? { keepalive: true } : {}),
    });
    if (res.ok) return { kind: 'saved' };
    if (res.status === 401) return { kind: 'signed-out' };
    if (res.status === 400 || res.status === 413) return { kind: 'rejected' };
    return { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}
