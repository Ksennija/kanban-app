import { describe, expect, it } from '@jest/globals';
import type { ColumnType } from '../app/types/kanban';
import { moveTaskInColumns } from './moveTask';

const makeColumns = (): ColumnType[] => [
  {
    id: 'a',
    title: 'A',
    tasks: [
      { id: 'a1', title: 'A1' },
      { id: 'a2', title: 'A2' },
      { id: 'a3', title: 'A3' },
    ],
  },
  { id: 'b', title: 'B', tasks: [{ id: 'b1', title: 'B1' }] },
  { id: 'c', title: 'C', tasks: [] },
];

const ids = (columns: ColumnType[], columnId: string) =>
  columns.find((c) => c.id === columnId)?.tasks.map((t) => t.id);

describe('moveTaskInColumns', () => {
  describe('within the same column', () => {
    it('moves a task down', () => {
      const result = moveTaskInColumns(makeColumns(), 'a1', 'a', 2);
      expect(ids(result, 'a')).toEqual(['a2', 'a3', 'a1']);
    });

    it('moves a task up', () => {
      const result = moveTaskInColumns(makeColumns(), 'a3', 'a', 0);
      expect(ids(result, 'a')).toEqual(['a3', 'a1', 'a2']);
    });

    it('moves a task one step', () => {
      const result = moveTaskInColumns(makeColumns(), 'a1', 'a', 1);
      expect(ids(result, 'a')).toEqual(['a2', 'a1', 'a3']);
    });

    it('returns the same state when dropped on its own position', () => {
      const columns = makeColumns();
      expect(moveTaskInColumns(columns, 'a2', 'a', 1)).toBe(columns);
    });
  });

  describe('across columns', () => {
    it('inserts at the start of the target', () => {
      const result = moveTaskInColumns(makeColumns(), 'a2', 'b', 0);
      expect(ids(result, 'a')).toEqual(['a1', 'a3']);
      expect(ids(result, 'b')).toEqual(['a2', 'b1']);
    });

    it('inserts at the end of the target', () => {
      const result = moveTaskInColumns(makeColumns(), 'a2', 'b', 1);
      expect(ids(result, 'b')).toEqual(['b1', 'a2']);
    });

    it('inserts in the middle of the target', () => {
      const result = moveTaskInColumns(makeColumns(), 'b1', 'a', 1);
      expect(ids(result, 'a')).toEqual(['a1', 'b1', 'a2', 'a3']);
      expect(ids(result, 'b')).toEqual([]);
    });

    it('inserts into an empty column', () => {
      const result = moveTaskInColumns(makeColumns(), 'a1', 'c', 0);
      expect(ids(result, 'c')).toEqual(['a1']);
      expect(ids(result, 'a')).toEqual(['a2', 'a3']);
    });
  });

  describe('edge cases', () => {
    it('clamps an index that is too large', () => {
      const result = moveTaskInColumns(makeColumns(), 'a1', 'b', 99);
      expect(ids(result, 'b')).toEqual(['b1', 'a1']);
    });

    it('clamps a negative index', () => {
      const result = moveTaskInColumns(makeColumns(), 'a1', 'b', -5);
      expect(ids(result, 'b')).toEqual(['a1', 'b1']);
    });

    it('returns the same state for an unknown task', () => {
      const columns = makeColumns();
      expect(moveTaskInColumns(columns, 'nope', 'b', 0)).toBe(columns);
    });

    it('returns the same state for an unknown target column', () => {
      const columns = makeColumns();
      expect(moveTaskInColumns(columns, 'a1', 'nope', 0)).toBe(columns);
    });

    it('does not mutate the input', () => {
      const columns = makeColumns();
      const snapshot = JSON.parse(JSON.stringify(columns));
      moveTaskInColumns(columns, 'a1', 'b', 0);
      expect(columns).toEqual(snapshot);
    });

    it('keeps the task title when moving', () => {
      const result = moveTaskInColumns(makeColumns(), 'a1', 'b', 0);
      expect(result.find((c) => c.id === 'b')?.tasks[0]).toEqual({
        id: 'a1',
        title: 'A1',
      });
    });
  });
});
