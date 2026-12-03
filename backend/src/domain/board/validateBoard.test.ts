import {
  MAX_COLUMNS,
  MAX_TASKS_PER_COLUMN,
  MAX_TITLE_LENGTH,
  validateBoard,
} from './validateBoard.js';

const board = () => [
  { id: 'c1', title: 'Todo', tasks: [{ id: 't1', title: 'Write tests' }] },
  { id: 'c2', title: 'Done', tasks: [] },
];

const reason = (input: unknown) => {
  const result = validateBoard(input);
  return result.ok ? null : result.reason;
};

describe('validateBoard', () => {
  it('accepts a valid board and returns it unchanged', () => {
    const result = validateBoard(board());

    expect(result).toEqual({ ok: true, columns: board() });
  });

  it('accepts an empty board', () => {
    expect(validateBoard([])).toEqual({ ok: true, columns: [] });
  });

  it('drops fields it does not know, on the board, columns and tasks', () => {
    const input = [
      {
        id: 'c1',
        title: 'Todo',
        color: 'red',
        tasks: [{ id: 't1', title: 'A', done: true }],
      },
    ];

    expect(validateBoard(input)).toEqual({
      ok: true,
      columns: [{ id: 'c1', title: 'Todo', tasks: [{ id: 't1', title: 'A' }] }],
    });
  });

  it('trims the titles', () => {
    const input = [{ id: 'c1', title: '  Todo ', tasks: [{ id: 't1', title: ' A  ' }] }];

    expect(validateBoard(input)).toEqual({
      ok: true,
      columns: [{ id: 'c1', title: 'Todo', tasks: [{ id: 't1', title: 'A' }] }],
    });
  });

  it('does not change the input', () => {
    const input = [{ id: 'c1', title: ' Todo ', tasks: [{ id: 't1', title: 'A', x: 1 }] }];
    const copy = JSON.parse(JSON.stringify(input));

    validateBoard(input);

    expect(input).toEqual(copy);
  });

  describe('shape', () => {
    it.each([undefined, null, 'x', 42, {}, { columns: [] }])('rejects %p as a board', (input) => {
      expect(reason(input)).toBe('not-an-array');
    });

    it.each([null, 'x', 42, []])('rejects %p as a column', (column) => {
      expect(reason([column])).toBe('invalid-column');
    });

    it('rejects a column without tasks or with tasks that are not an array', () => {
      expect(reason([{ id: 'c1', title: 'Todo' }])).toBe('invalid-column');
      expect(reason([{ id: 'c1', title: 'Todo', tasks: 'x' }])).toBe('invalid-column');
    });

    it.each([null, 'x', 42, []])('rejects %p as a task', (task) => {
      expect(reason([{ id: 'c1', title: 'Todo', tasks: [task] }])).toBe('invalid-task');
    });
  });

  describe('ids and titles', () => {
    it.each([undefined, 42, '', '   '])('rejects %p as a column id', (id) => {
      expect(reason([{ id, title: 'Todo', tasks: [] }])).toBe('invalid-id');
    });

    it.each([undefined, 42, '', '   '])('rejects %p as a task id', (id) => {
      expect(reason([{ id: 'c1', title: 'Todo', tasks: [{ id, title: 'A' }] }])).toBe('invalid-id');
    });

    it.each([undefined, 42, '', '   '])('rejects %p as a column title', (title) => {
      expect(reason([{ id: 'c1', title, tasks: [] }])).toBe('invalid-title');
    });

    it.each([undefined, 42, '', '   '])('rejects %p as a task title', (title) => {
      expect(reason([{ id: 'c1', title: 'Todo', tasks: [{ id: 't1', title }] }])).toBe(
        'invalid-title',
      );
    });

    it('accepts a title of exactly the maximum length and rejects one character more', () => {
      const ok = 'a'.repeat(MAX_TITLE_LENGTH);
      expect(reason([{ id: 'c1', title: ok, tasks: [{ id: 't1', title: ok }] }])).toBeNull();
      expect(reason([{ id: 'c1', title: ok + 'a', tasks: [] }])).toBe('invalid-title');
      expect(reason([{ id: 'c1', title: 'Todo', tasks: [{ id: 't1', title: ok + 'a' }] }])).toBe(
        'invalid-title',
      );
    });

    it('counts the length after trimming', () => {
      const title = ' ' + 'a'.repeat(MAX_TITLE_LENGTH) + ' ';
      expect(reason([{ id: 'c1', title, tasks: [] }])).toBeNull();
    });

    it('rejects an id that is too long', () => {
      expect(reason([{ id: 'x'.repeat(101), title: 'Todo', tasks: [] }])).toBe('invalid-id');
    });
  });

  describe('duplicates', () => {
    it('rejects two columns with the same id', () => {
      const input = [
        { id: 'c1', title: 'A', tasks: [] },
        { id: 'c1', title: 'B', tasks: [] },
      ];
      expect(reason(input)).toBe('duplicate-id');
    });

    it('rejects two tasks with the same id in one column', () => {
      const input = [
        {
          id: 'c1',
          title: 'A',
          tasks: [
            { id: 't1', title: 'x' },
            { id: 't1', title: 'y' },
          ],
        },
      ];
      expect(reason(input)).toBe('duplicate-id');
    });

    it('rejects two tasks with the same id in different columns', () => {
      const input = [
        { id: 'c1', title: 'A', tasks: [{ id: 't1', title: 'x' }] },
        { id: 'c2', title: 'B', tasks: [{ id: 't1', title: 'y' }] },
      ];
      expect(reason(input)).toBe('duplicate-id');
    });

    it('allows a column and a task to share an id (they are different kinds)', () => {
      const input = [{ id: '1', title: 'A', tasks: [{ id: '1', title: 'x' }] }];
      expect(reason(input)).toBeNull();
    });
  });

  describe('limits', () => {
    const columns = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `c${i}`, title: 'A', tasks: [] }));
    const tasks = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `t${i}`, title: 'x' }));

    it('accepts the maximum number of columns and rejects one more', () => {
      expect(reason(columns(MAX_COLUMNS))).toBeNull();
      expect(reason(columns(MAX_COLUMNS + 1))).toBe('too-many-columns');
    });

    it('accepts the maximum number of tasks in a column and rejects one more', () => {
      expect(reason([{ id: 'c1', title: 'A', tasks: tasks(MAX_TASKS_PER_COLUMN) }])).toBeNull();
      expect(reason([{ id: 'c1', title: 'A', tasks: tasks(MAX_TASKS_PER_COLUMN + 1) }])).toBe(
        'too-many-tasks',
      );
    });
  });
});
