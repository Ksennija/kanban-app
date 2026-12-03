import type { ColumnType } from '../app/types/kanban';

/**
 * Moves a column to `toIndex` (its final position in the list).
 * Returns the same array reference when nothing changes.
 */
export const moveColumnInColumns = (
  columns: ColumnType[],
  columnId: string,
  toIndex: number
): ColumnType[] => {
  const fromIndex = columns.findIndex((c) => c.id === columnId);
  if (fromIndex === -1) return columns;

  const index = Math.min(Math.max(toIndex, 0), columns.length - 1);
  if (index === fromIndex) return columns;

  const result = [...columns];
  const [column] = result.splice(fromIndex, 1);
  result.splice(index, 0, column);
  return result;
};
