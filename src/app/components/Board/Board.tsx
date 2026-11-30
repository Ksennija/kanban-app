import { useBoardStore } from "../../store/boardStore";
import { Column } from "../Column/Column";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import type { DragEndEvent } from "@dnd-kit/react";

import styles from "./Board.module.scss";

export const Board = () => {
  const columns = useBoardStore((s) => s.columns);

  const moveTask = useBoardStore((s) => s.moveTask);

  const handleDragEnd = (event: DragEndEvent) => {
    if (event.canceled) return;

    const { source } = event.operation;
    if (!isSortable(source)) return;

    const { index, group, initialIndex, initialGroup } = source;
    if (group === undefined) return;
    if (index === initialIndex && group === initialGroup) return;

    moveTask(String(source.id), String(group), index);
  };

  return (
    <DragDropProvider onDragEnd={handleDragEnd}>
      <div className={styles.board}>
        {columns.map((column) => (
          <Column key={column.id} columnId={column.id} />
        ))}
      </div>
    </DragDropProvider>
  );
};
