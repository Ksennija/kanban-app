import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ColumnType } from '../types/kanban';
import { moveTaskInColumns } from '../utils/moveTask';
import { moveColumnInColumns } from '../utils/moveColumn';
import { boardStorageKey } from '../utils/boardStorage';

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

export const useBoardStore = create<BoardStore>()(
  persist(
    (set) => ({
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
    }),
    {
      // The key of the signed-in user's board is set by switchBoardUser. This one is only the key
      // before anyone is signed in, and it is not read again once a user is switched in.
      name: 'kanban-board',
      // Saved data that cannot be parsed counts as "nothing saved".
      storage: createJSONStorage(() => ({
        getItem: (name) => {
          const value = localStorage.getItem(name);
          if (value === null) return null;
          try {
            JSON.parse(value);
            return value;
          } catch {
            return null;
          }
        },
        setItem: (name, value) => localStorage.setItem(name, value),
        removeItem: (name) => localStorage.removeItem(name),
      })),
      // Runs on every hydrate. Nothing saved, or saved data of the wrong shape, means the starting
      // board, so a user never keeps the previous user's in-memory board.
      merge: (persisted, current) => {
        const columns = (persisted as { columns?: unknown } | undefined)?.columns;
        return {
          ...current,
          columns: Array.isArray(columns) ? (columns as ColumnType[]) : initialColumns,
        };
      },
    }
  )
);

/**
 * Switches the board to the signed-in user's saved board (the starting board if there is none).
 * The reset happens while hydrating, so nothing is written to the previous or the next user's key
 * on the way. An empty email rejects and leaves the current board as it is.
 */
export async function switchBoardUser(email: string): Promise<void> {
  const name = boardStorageKey(email);
  useBoardStore.persist.setOptions({ name });
  await useBoardStore.persist.rehydrate();
}
