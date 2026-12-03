import { useRef } from "react";
import { useBoardStore } from "../../store/boardStore";
import { Column } from "../Column/Column";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import type { DragEndEvent, DragOverEvent } from "@dnd-kit/react";
import type { ColumnType } from "../../types/kanban";

import styles from "./Board.module.scss";

export const Board = () => {
  const columns = useBoardStore((s) => s.columns);
  const moveTask = useBoardStore((s) => s.moveTask);
  const moveColumn = useBoardStore((s) => s.moveColumn);

  // Board as it was when the drag started, to restore it if the drag is cancelled.
  const snapshot = useRef<ColumnType[] | null>(null);

  // The store is updated while dragging (not only on drop), so React and
  // dnd-kit always agree on where the card is. Moving the card's element
  // behind React's back made React crash with a removeChild error.
  const handleDragOver = (event: DragOverEvent) => {
    // The store drives the layout, so skip dnd-kit's own (optimistic) moving of
    // the card's element. Having both move cards let the two fall out of sync.
    event.preventDefault();

    const { source, target } = event.operation;
    if (!source || !target || target.id === source.id) return;

    const current = useBoardStore.getState().columns;

    // Dragging a column: only other columns are valid targets.
    if (source.type === "column") {
      if (target.type !== "column") return;
      const toIndex = current.findIndex(
        (c) => c.id === String(target.data?.columnId)
      );
      if (toIndex !== -1) moveColumn(String(source.data?.columnId), toIndex);
      return;
    }

    // Dragging a task.
    if (!isSortable(source)) return;
    const taskId = String(source.id);

    if (target.type === "column") {
      // Over a column itself (empty column or space below its cards): append.
      const toColumn = current.find(
        (c) => c.id === String(target.data?.columnId)
      );
      const fromColumn = current.find((c) =>
        c.tasks.some((t) => t.id === taskId)
      );
      if (toColumn && fromColumn && toColumn.id !== fromColumn.id) {
        moveTask(taskId, toColumn.id, toColumn.tasks.length);
      }
      return;
    }

    if (isSortable(target)) {
      // Over another card: take that card's place.
      const toColumn = current.find((c) => c.id === String(target.group));
      const toIndex = toColumn?.tasks.findIndex(
        (t) => t.id === String(target.id)
      );
      if (toColumn && toIndex !== undefined && toIndex !== -1) {
        moveTask(taskId, toColumn.id, toIndex);
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (event.canceled && snapshot.current) {
      useBoardStore.setState({ columns: snapshot.current });
    }
    snapshot.current = null;
  };

  return (
    <DragDropProvider
      onDragStart={() => {
        snapshot.current = useBoardStore.getState().columns;
      }}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className={styles.board}>
        {columns.map((column, index) => (
          <Column key={column.id} columnId={column.id} index={index} />
        ))}
      </div>
    </DragDropProvider>
  );
};
