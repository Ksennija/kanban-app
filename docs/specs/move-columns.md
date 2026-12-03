# Spec: Move columns by dragging (GitHub issue #7)

## Context
Columns (Todo, In Progress, Done) are fixed in their initial order. Task dragging already works (issue #1, PR #6): cards are `useSortable` items, `Board.handleDragOver` updates the store while dragging, and column drop areas use the prefixed id `column-<id>`. This feature lets users reorder the columns themselves. An earlier attempt exists in commit `b1e17b6` (not on `main`). It is a useful reference, but it handles the move only on drop, uses `group: "board"`, and does not account for the id clash between tasks and columns.

## Current code (inspected)
- `Column.tsx`: `useDroppable({ id: "column-<id>", data: { columnId }, type: "column", accept: "item", collisionPriority: 1 })`. The title is a plain `h2`.
- `Board.tsx`: `onDragStart` snapshots the board; `onDragOver` calls `event.preventDefault()` (the store drives the layout), then moves tasks via `moveTask`; `onDragEnd` restores the snapshot if cancelled. It tells column targets from card targets with `isSortable(target)`.
- `boardStore.ts`: `columns` array persisted to localStorage (`kanban-board`); `moveTask(taskId, toColumnId, toIndex)` uses the pure `moveTaskInColumns` (`src/utils/moveTask.ts`, 14 Jest tests).
- dnd-kit shares one id space between cards and columns; seed ids reuse `'1'`, `'2'`, `'3'` for both. Column ids must stay prefixed.
- `@dnd-kit/react@0.4.0`: a sortable accepts `type`/`accept`, and a `handleRef` can restrict dragging to a handle.

## User flow
1. The user presses and drags a column by its title. The title shows a grab cursor.
2. The column follows the pointer. The other columns slide aside while dragging.
3. On drop, the column keeps its new position. Pressing Escape mid-drag restores the previous order.
4. The order survives a reload.
5. Tasks keep working: cards can be reordered, moved between columns and dropped into empty columns, and the input and buttons stay usable.

## Frontend changes
- **Column.tsx**: replace `useDroppable` with `useSortable({ id: "column-<id>", index, type: "column", accept: ["column", "item"], collisionPriority: 1, data: { columnId } })`, and attach `handleRef` to the title. The same element stays the drop area for tasks, so empty columns still accept cards. Add an `index` prop and a dragging style.
- **Board.tsx**: pass `index` to each `Column`. In `handleDragOver`, branch on the source's `type`:
  - Source is a **column**: if the target is another column, `moveColumn(columnId, target index)`. Ignore anything else.
  - Source is a **task**: keep the current logic, but tell column targets from card targets by `target.type` instead of `isSortable(target)`, because columns are now sortable too.
- **TaskCard.tsx**: no change expected (`type: "item"`, `accept: "item"`).

## Data / store changes (no backend or API)
- New pure function `moveColumnInColumns(columns, columnId, toIndex)` in `src/utils/moveColumn.ts`. It returns the same array when nothing changes, and does not mutate its input.
- New store action `moveColumn(columnId, toIndex)` that calls it.
- Persisted shape does not change (the order of the `columns` array is the data). No migration is needed.

## Error and edge cases
- Cancelled drag (Escape): restore the snapshot taken at drag start (already in place).
- Unknown column id, or an out-of-range index: unchanged state for an unknown id; index clamped to the range.
- Dropped at its own position: no state change.
- Dragging a column over a card: ignored, because cards only accept `"item"`.
- Dragging a task over a column: unchanged behaviour (append, or insert at the hovered card).
- Id clash between a task and a column with the same raw id: prevented by keeping the `column-` prefix. Both types are covered by the test data.
- Dragging from the input or buttons: not a drag, because only the title is the handle.
- Stale persisted data: columns are matched by id, so unknown ids are ignored safely.

## Acceptance criteria
- Dragging a column by its title reorders the columns, and the others shift while dragging.
- Escape mid-drag restores the previous order.
- The new order persists after a reload.
- Task reordering, moving between columns, and dropping into empty columns all still work, including dragging the last card of a column.
- Dragging a task never moves a column, and dragging a column never moves a task.
- Adding and editing tasks still works.
- `npm run lint`, `npm run build` and `npm test` pass.

## Tests
- **Unit (write first, Jest):** `moveColumnInColumns`: move forward and back, to first and last, same position returns the same array, unknown id, index clamping, input not mutated, tasks stay with their column, and ids that look like task ids.
- **Store:** `moveColumn` updates the order and leaves tasks unchanged.
- **Interaction check (headless Chrome, as for #1):** a scripted sequence of column drags and task drags, including an empty column, asserting final order and task counts. Not part of the repo.
- **Manual in `npm run dev`:** column drag, Escape, reload, plus the task checks above.

## Assumptions
- Whole-column dragging uses the title as the handle, so the input, buttons and card drags are never affected.
- The column order is stored as the order of the `columns` array, so no extra field is needed.
- Updating the store during the drag (as for tasks) is safe for columns too.
- dnd-kit's `type`/`accept` filtering keeps columns and cards from targeting each other. To verify while implementing.
- Single-user, client-only app.

## Out of scope
- Adding, renaming or deleting columns.
- Keyboard-only column reordering beyond what dnd-kit provides by default.
- Touch-specific tuning, animations beyond the library defaults, and a custom drag overlay.
- Moving columns across screens or scrolling the board while dragging.
- Component and end-to-end tests committed to the repo.
