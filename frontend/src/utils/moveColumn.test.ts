import { describe, expect, it } from '@jest/globals';
import type { ColumnType } from '../app/types/kanban';
import { moveColumnInColumns } from './moveColumn';

// Task ids deliberately reuse the column ids ('1', '2', '3'), like the seed data.
const makeColumns = (): ColumnType[] => [
  { id: '1', title: 'Todo', tasks: [{ id: '1', title: 'T1' }, { id: '2', title: 'T2' }] },
  { id: '2', title: 'In Progress', tasks: [{ id: '3', title: 'T3' }] },
  { id: '3', title: 'Done', tasks: [] },
  { id: '4', title: 'Archive', tasks: [{ id: '4', title: 'T4' }] },
];

const order = (columns: ColumnType[]) => columns.map((c) => c.id);

describe('moveColumnInColumns', () => {
  describe('reordering', () => {
    it('moves a column forward', () => {
      const result = moveColumnInColumns(makeColumns(), '1', 2);
      expect(order(result)).toEqual(['2', '3', '1', '4']);
    });

    it('moves a column back', () => {
      const result = moveColumnInColumns(makeColumns(), '3', 0);
      expect(order(result)).toEqual(['3', '1', '2', '4']);
    });

    it('moves a column one step', () => {
      const result = moveColumnInColumns(makeColumns(), '2', 2);
      expect(order(result)).toEqual(['1', '3', '2', '4']);
    });

    it('moves a column to the first position', () => {
      const result = moveColumnInColumns(makeColumns(), '4', 0);
      expect(order(result)).toEqual(['4', '1', '2', '3']);
    });

    it('moves a column to the last position', () => {
      const result = moveColumnInColumns(makeColumns(), '1', 3);
      expect(order(result)).toEqual(['2', '3', '4', '1']);
    });
  });

  describe('no-op cases', () => {
    it('returns the same state when dropped on its own position', () => {
      const columns = makeColumns();
      expect(moveColumnInColumns(columns, '2', 1)).toBe(columns);
    });

    it('returns the same state for an unknown column', () => {
      const columns = makeColumns();
      expect(moveColumnInColumns(columns, 'nope', 0)).toBe(columns);
    });
  });

  describe('index clamping', () => {
    it('clamps an index that is too large to the last position', () => {
      const result = moveColumnInColumns(makeColumns(), '1', 99);
      expect(order(result)).toEqual(['2', '3', '4', '1']);
    });

    it('clamps a negative index to the first position', () => {
      const result = moveColumnInColumns(makeColumns(), '4', -5);
      expect(order(result)).toEqual(['4', '1', '2', '3']);
    });

    it('returns the same state when a clamped index is the current position', () => {
      const columns = makeColumns();
      expect(moveColumnInColumns(columns, '4', 99)).toBe(columns);
    });
  });

  describe('data integrity', () => {
    it('keeps each column\'s tasks with it', () => {
      const result = moveColumnInColumns(makeColumns(), '1', 3);
      const moved = result.find((c) => c.id === '1');
      expect(moved?.tasks.map((t) => t.id)).toEqual(['1', '2']);
      expect(result.find((c) => c.id === '2')?.tasks.map((t) => t.id)).toEqual(['3']);
    });

    it('moves an empty column', () => {
      const result = moveColumnInColumns(makeColumns(), '3', 0);
      expect(order(result)).toEqual(['3', '1', '2', '4']);
      expect(result[0].tasks).toEqual([]);
    });

    it('treats a column id as a column even when a task has the same id', () => {
      // Task '1' and column '1' share an id; only the column should move.
      const result = moveColumnInColumns(makeColumns(), '1', 1);
      expect(order(result)).toEqual(['2', '1', '3', '4']);
      expect(result.find((c) => c.id === '1')?.tasks.map((t) => t.id)).toEqual(['1', '2']);
    });

    it('keeps the same column objects (only the order changes)', () => {
      const columns = makeColumns();
      const result = moveColumnInColumns(columns, '1', 2);
      expect(result.find((c) => c.id === '1')).toBe(columns[0]);
    });

    it('does not mutate the input', () => {
      const columns = makeColumns();
      const snapshot = JSON.parse(JSON.stringify(columns));
      moveColumnInColumns(columns, '1', 3);
      expect(columns).toEqual(snapshot);
    });

    it('keeps every column exactly once', () => {
      const result = moveColumnInColumns(makeColumns(), '2', 0);
      expect([...order(result)].sort()).toEqual(['1', '2', '3', '4']);
    });
  });
});
