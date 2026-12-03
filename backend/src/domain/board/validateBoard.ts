export const MAX_COLUMNS = 20;
export const MAX_TASKS_PER_COLUMN = 500;
export const MAX_TITLE_LENGTH = 200;
export const MAX_ID_LENGTH = 100;

export type BoardTask = { id: string; title: string };
export type BoardColumn = { id: string; title: string; tasks: BoardTask[] };

export type BoardRejection =
  | 'not-an-array'
  | 'invalid-column'
  | 'invalid-task'
  | 'invalid-id'
  | 'invalid-title'
  | 'duplicate-id'
  | 'too-many-columns'
  | 'too-many-tasks';

export type BoardValidation =
  | { ok: true; columns: BoardColumn[] }
  | { ok: false; reason: BoardRejection };

type Rejected = { rejected: BoardRejection };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const reject = (rejected: BoardRejection): Rejected => ({ rejected });
const isRejected = (value: unknown): value is Rejected =>
  typeof value === 'object' && value !== null && 'rejected' in value;

function readId(value: unknown): string | Rejected {
  if (typeof value !== 'string' || value.trim() === '' || value.length > MAX_ID_LENGTH) {
    return reject('invalid-id');
  }
  return value;
}

function readTitle(value: unknown): string | Rejected {
  if (typeof value !== 'string') return reject('invalid-title');
  const title = value.trim();
  if (title === '' || title.length > MAX_TITLE_LENGTH) return reject('invalid-title');
  return title;
}

/**
 * Checks a board as a user's browser sends it and returns a clean copy: only the known fields, with
 * trimmed titles. Plain rules only: no HTTP, no database. The input is never changed.
 *
 * Rules: an array of at most MAX_COLUMNS columns; each column has an id, a title and an array of at
 * most MAX_TASKS_PER_COLUMN tasks; each task has an id and a title; titles are 1 to MAX_TITLE_LENGTH
 * characters after trimming; column ids are unique, and so are task ids across the whole board.
 */
export function validateBoard(input: unknown): BoardValidation {
  if (!Array.isArray(input)) return { ok: false, reason: 'not-an-array' };
  if (input.length > MAX_COLUMNS) return { ok: false, reason: 'too-many-columns' };

  const columnIds = new Set<string>();
  const taskIds = new Set<string>();
  const columns: BoardColumn[] = [];

  for (const rawColumn of input) {
    if (!isRecord(rawColumn) || !Array.isArray(rawColumn.tasks)) {
      return { ok: false, reason: 'invalid-column' };
    }
    const id = readId(rawColumn.id);
    if (isRejected(id)) return { ok: false, reason: id.rejected };
    const title = readTitle(rawColumn.title);
    if (isRejected(title)) return { ok: false, reason: title.rejected };
    if (columnIds.has(id)) return { ok: false, reason: 'duplicate-id' };
    columnIds.add(id);
    if (rawColumn.tasks.length > MAX_TASKS_PER_COLUMN) {
      return { ok: false, reason: 'too-many-tasks' };
    }

    const tasks: BoardTask[] = [];
    for (const rawTask of rawColumn.tasks) {
      if (!isRecord(rawTask)) return { ok: false, reason: 'invalid-task' };
      const taskId = readId(rawTask.id);
      if (isRejected(taskId)) return { ok: false, reason: taskId.rejected };
      const taskTitle = readTitle(rawTask.title);
      if (isRejected(taskTitle)) return { ok: false, reason: taskTitle.rejected };
      if (taskIds.has(taskId)) return { ok: false, reason: 'duplicate-id' };
      taskIds.add(taskId);
      tasks.push({ id: taskId, title: taskTitle });
    }
    columns.push({ id, title, tasks });
  }

  return { ok: true, columns };
}
