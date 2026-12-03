import { useSortable } from "@dnd-kit/react/sortable";
import { useState, useRef, useEffect } from "react";
import { useBoardStore } from "../../store/boardStore";

import styles from "./TaskCard.module.scss";

interface Props {
  taskId: string;
  columnId: string;
  index: number;
}

export const TaskCard = ({ taskId, columnId, index }: Props) => {
  const task = useBoardStore((s) =>
    s.columns.find((c) => c.id === columnId)?.tasks.find((t) => t.id === taskId)
  );
  const deleteTask = useBoardStore((s) => s.deleteTask);
  const updateTask = useBoardStore((s) => s.updateTask);

  const { ref } = useSortable({
    id: taskId,
    index,
    group: columnId,
    type: "item",
    accept: "item",
    data: { columnId },
  });

  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  if (!task) return null;

  const handleEditStart = () => {
    setInputValue(task.title);
    setIsEditing(true);
  };

  const handleSave = () => {
    const title = inputValue.trim();
    if (title && title !== task.title) {
      updateTask(columnId, taskId, title);
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  // Pressing Save or Cancel must not take focus from the field: that would save it through onBlur
  // before the click is handled. The action runs on click, after the mouse button is released, so
  // the Edit button that replaces these two never receives that click.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSave();
    if (e.key === "Escape") handleCancel();
  };

  if (isEditing) {
    return (
      <div className={styles.card}>
        <input
          ref={inputRef}
          className={styles.editInput}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
        />
        <div className={styles.editActions}>
          <button
            className={styles.saveButton}
            onMouseDown={keepFocus}
            onClick={handleSave}
            aria-label="Save"
          >
            ✓
          </button>
          <button
            className={styles.cancelButton}
            onMouseDown={keepFocus}
            onClick={handleCancel}
            aria-label="Cancel"
          >
            ×
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card} ref={ref}>
      <span>{task.title}</span>
      <div className={styles.actions}>
        <button
          className={styles.editButton}
          onClick={handleEditStart}
          aria-label="Edit task"
        >
          ✎
        </button>
        <button
          className={styles.deleteButton}
          onClick={() => deleteTask(columnId, taskId)}
          aria-label="Delete task"
        >
          ×
        </button>
      </div>
    </div>
  );
};
