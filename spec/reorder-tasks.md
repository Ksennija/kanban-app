# Spec: Reorder tasks within a column (GitHub issue #1)

## Context
Tasks can be dragged between columns but not reordered inside one. `Board.handleDragEnd` (src/app/components/Board/Board.tsx) only acts when source and target columns differ, and `moveTask` (src/app/store/boardStore.ts) always appends. Goal: drag a card to a position within or across columns, with cards shifting live, using dnd-kit's sortable (Option 1). State is a client-only Zustand store persisted to localStorage (`kanban-board`).

## Current code (inspected)
- `TaskCard.tsx`: `useDraggable({ id: taskId, data: { columnId } })`; edit mode returns early with no drag ref.
- `Column.tsx`: `useDroppable({ id: columnId })`; renders `column.tasks.map(...)`.
- `Board.tsx`: `DragDropProvider onDragEnd`; calls `moveTask(taskId, from, to)` only if columns differ.
- `boardStore.ts`: `moveTask(taskId, fromColumnId, toColumnId)` removes the task from source, appends to target.
- `@dnd-kit/react@0.4.0` exports `useSortable` from `@dnd-kit/react/sortable`, with `index`, `group`, `type`, `accept`. The sortable exposes `index`, `group`, `initialIndex`, `initialGroup`. `isSortable` is exported. `OptimisticSortingPlugin` is on by default. `CollisionPriority` lives in `@dnd-kit/abstract` (transitive dependency only).
- Working tree is currently clean. The Jest files seen in the earlier git status (`jest.config.cjs`, `tsconfig.jest.json`, `src/utils/`) no longer exist, and there is no test runner in package.json.

## User flow
1. User presses and drags a card. The card follows the pointer; other cards in the column slide aside to show the drop slot.
2. Dropping within the same column puts the card at that slot.
3. Dragging over another column inserts at the hovered slot, or at the end if hovering the empty area of the column. An empty column accepts drops.
4. Escape or a cancelled drag leaves the board unchanged.
5. The order survives a reload (persist middleware).
6. Keyboard: the sortable keyboard plugin lets users move cards with Space/arrows. Behaviour comes from the library and is not custom-built.

## Frontend changes
- **TaskCard.tsx**: replace `useDraggable` with `useSortable({ id: taskId, index, group: columnId, type: 'item', accept: 'item', data: { columnId } })`. Add an `index` prop. Hooks stay above the early return for edit mode.
- **Column.tsx**: pass `index` to each `TaskCard`. Change the droppable to `useDroppable({ id: columnId, type: 'column', accept: 'item', collisionPriority: low })` so cards win over the column when hovering a card. Use a numeric priority, or import `CollisionPriority` from `@dnd-kit/abstract` (add it as a direct dependency if so).
- **Board.tsx** `handleDragEnd`: return if `event.canceled`. If `isSortable(source)`, read `index/group/initialIndex/initialGroup`. If both are unchanged, do nothing. Otherwise call `moveTask(taskId, String(group), index)`. Remove the old `target.id`/`data.columnId` logic.
- **Styling** (optional): a dragging style on `.card` via `isDragging` from `useSortable`.

## Data / store changes (no backend or API; none exists)
- `moveTask(taskId, toColumnId, toIndex)`: finds the task's current column itself, removes it, and inserts at `toIndex`. `toIndex` is the final index in the target column, as reported by the sortable after optimistic sorting. This covers same-column and cross-column moves.
- Put the logic in a pure function `moveTaskInColumns(columns, taskId, toColumnId, toIndex)` in `src/utils/moveTask.ts`, and call it from the store.
- Persisted shape (`columns[].tasks[]`) does not change, so existing localStorage data stays valid. No migration or version bump is needed.

## Error and edge cases
- Drop outside any target, or a cancelled drag: no state change.
- Unknown task id or column id: return state unchanged, no throw.
- `toIndex` out of range (negative or too large): clamp to `[0, length]`.
- Dropped on its own position: no-op, no re-render churn.
- Empty target column: insert at index 0.
- Card in edit mode is not draggable (no sortable ref). This matches current behaviour.
- Stale persisted state with a missing column: ignored safely.

## Acceptance criteria
- Dragging within a column reorders it, with live shifting during drag.
- Dragging to another column inserts at the dropped position, and the source column closes the gap.
- Dropping into an empty column works.
- Cancelling a drag (Escape) changes nothing.
- Order persists after a reload.
- Add, edit and delete still work. Edit mode is unaffected.
- `npm run build` and `npm run lint` pass.

## Tests
- No runner is installed. Proposal: add Jest (as the ticket says) with ts-jest and a node environment, because only pure functions are tested. Vitest would be the lighter alternative for a Vite project.
- Unit tests for `moveTaskInColumns`: move down and up in the same column, to first and last, no-op on same index, cross-column insert at start, middle and end, into an empty column, unknown ids, index clamping, and immutability (input not mutated).
- Store test: `useBoardStore.getState().moveTask(...)` updates `columns` correctly.
- Manual check with `npm run dev`: same-column reorder, cross-column insert, empty column, Escape, reload persistence, keyboard drag.
- Component tests for drag interactions are out of scope. jsdom does not support the pointer layout dnd-kit needs.

## Assumptions
- Index reported by the sortable after optimistic sorting is the correct final index (to verify while implementing).
- Task ids are unique across all columns, which holds because they come from `crypto.randomUUID()`. The seed ids '1'..'4' are also unique.
- Single-user, client-only app. No concurrency or server sync.
- Work goes on a new branch (`feature/1-reorder-tasks`) from the clean `dragAndDrop` branch. Branch not created yet.

## Out of scope
- Reordering columns.
- Backend, API or multi-user sync.
- Drag handles, custom drag overlay or animations beyond library defaults.
- Multi-select drag, undo/redo.
- Component or end-to-end drag tests.
- Cleaning up the old uncommitted Jest setup.

## Verification
1. `npm run lint && npm run build`.
2. Run the unit tests.
3. `npm run dev` and walk through the manual checklist above.
