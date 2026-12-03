import type { ColumnType } from '../app/types/kanban';

/**
 * Moves a task to `toIndex` inside `toColumnId` (the final index in that column).
 * Works for both same-column reordering and cross-column moves.
 * Returns the same array reference when nothing changes.
 */
export const moveTaskInColumns = (
  columns: ColumnType[],
  taskId: string,
  toColumnId: string,
  toIndex: number
): ColumnType[] => {
  const fromColumn = columns.find((c) => c.tasks.some((t) => t.id === taskId));
  const toColumn = columns.find((c) => c.id === toColumnId);
  if (!fromColumn || !toColumn) return columns;

  const task = fromColumn.tasks.find((t) => t.id === taskId)!;
  const fromIndex = fromColumn.tasks.indexOf(task);

  const withoutTask = fromColumn.tasks.filter((t) => t.id !== taskId);
  const targetLength =
    fromColumn.id === toColumn.id ? withoutTask.length : toColumn.tasks.length;
  const index = Math.min(Math.max(toIndex, 0), targetLength);

  if (fromColumn.id === toColumn.id && index === fromIndex) return columns;

  return columns.map((col) => {
    if (col.id === fromColumn.id && col.id === toColumn.id) {
      const tasks = [...withoutTask];
      tasks.splice(index, 0, task);
      return { ...col, tasks };
    }
    if (col.id === fromColumn.id) return { ...col, tasks: withoutTask };
    if (col.id === toColumn.id) {
      const tasks = [...col.tasks];
      tasks.splice(index, 0, task);
      return { ...col, tasks };
    }
    return col;
  });
};
