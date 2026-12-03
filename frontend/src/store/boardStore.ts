import { create } from 'zustand';
import type { ColumnType } from '../types/kanban';
import { moveTaskInColumns } from '../utils/moveTask';
import { moveColumnInColumns } from '../utils/moveColumn';

interface BoardStore {
  columns: ColumnType[];
  addTask: (columnId: string, title: string) => void;
  deleteTask: (columnId: string, taskId: string) => void;
  updateTask: (columnId: string, taskId: string, title: string) => void;
  moveTask: (taskId: string, toColumnId: string, toIndex: number) => void;
  moveColumn: (columnId: string, toIndex: number) => void;
}

export const initialColumns: ColumnType[] = [
  {
    id: '1',
    title: 'Todo',
    tasks: [
      { id: '1', title: 'Create layout' },
      { id: '2', title: 'Setup drag and drop' },
    ],
  },
  {
    id: '2',
    title: 'In Progress',
    tasks: [{ id: '3', title: 'Build board state' }],
  },
  {
    id: '3',
    title: 'Done',
    tasks: [{ id: '4', title: 'Create React app' }],
  },
];

// The board of the signed-in user. Loading it from the server and saving changes is boardSync's job.
export const useBoardStore = create<BoardStore>()((set) => ({
  columns: initialColumns,

  addTask: (columnId, title) =>
    set((state) => ({
      columns: state.columns.map((col) =>
        col.id === columnId
          ? { ...col, tasks: [...col.tasks, { id: crypto.randomUUID(), title }] }
          : col
      ),
    })),

  deleteTask: (columnId, taskId) =>
    set((state) => ({
      columns: state.columns.map((col) =>
        col.id === columnId
          ? { ...col, tasks: col.tasks.filter((t) => t.id !== taskId) }
          : col
      ),
    })),

  updateTask: (columnId, taskId, title) =>
    set((state) => ({
      columns: state.columns.map((col) =>
        col.id === columnId
          ? {
              ...col,
              tasks: col.tasks.map((t) =>
                t.id === taskId ? { ...t, title } : t
              ),
            }
          : col
      ),
    })),

  moveTask: (taskId, toColumnId, toIndex) =>
    set((state) => {
      const columns = moveTaskInColumns(
        state.columns,
        taskId,
        toColumnId,
        toIndex
      );
      return columns === state.columns ? state : { columns };
    }),

  moveColumn: (columnId, toIndex) =>
    set((state) => {
      const columns = moveColumnInColumns(state.columns, columnId, toIndex);
      return columns === state.columns ? state : { columns };
    }),
}));
