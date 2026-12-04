# Spec: Two tabs, no silent overwrite

Issue #59. Builds on `spec/boardsInDatabase.md` (storing the board) and `spec/unsaved-changes.md` (asking before leaving).

## Context
Each tab loads the board once and saves the whole board after every change. With two tabs (or two devices) on the same account, the tab that saves last overwrites the other's changes without either user knowing. `spec/boardsInDatabase.md` accepted this ("last write wins") and noted that a version number would fix it.

## Decisions (with the repository owner)
- **On a conflict, ask the user:** "Load the latest" (drops this tab's unsaved changes) or "Keep my version" (overwrites the other change). Nothing is lost without a decision.
- **Stay fresh:** a tab that comes back into view fetches the latest board, but only if it has no unsaved changes of its own.
- Not included: automatic merging of two sets of changes, live updates (polling or push), and per-change history.

## Current state (inspected)
- `Board { userId, columns, updatedAt }`; `saveBoard` is an upsert, so the last save wins.
- `GET /api/board` returns `{ columns }`; `PUT /api/board` takes `{ columns }` and returns `{ columns }`.
- Frontend: `api/board.ts` (`getBoard`, `saveBoard` return results), `store/boardSync.ts` (load, debounced save with retries, `flushBoardSave`, `endSync`, `confirmLeaveBoard`, the hidden-tab save, `useBoardSaveState` with `idle`, `saving`, `saved`, `failed`, `rejected`), `BoardPage` (the status line and the load error).

## User flow
1. Tab A and tab B are open on the same board. Both show version 5.
2. The user changes the board in A. A saves: the server has version 5, accepts, stores it as version 6. B still shows version 5.
3. The user switches to B. B becomes visible and has nothing unsaved, so it fetches the board, sees version 6 and shows it. No conflict ever happens in this common case.
4. If the user changes B before switching (or both are open on two devices and edited at once), B's save carries version 5 and the server has 6: the server refuses with the current board. B shows "This board was changed in another tab or device. Your latest changes are not saved." with two buttons and stops saving.
   - **Load the latest:** B shows the server's board (version 6) and drops its own unsaved changes.
   - **Keep my version:** B saves its board over the server's, as version 7, and shows "Saved".
5. While a conflict is waiting, the tab asks before the user leaves, signs out or closes it, exactly as for a change that could not be saved.

## Backend, API and data
- **Model:** `Board` gets `version Int @default(1)`. The migration adds the column; existing boards become version 1. Row level security is unchanged.
- **`GET /api/board`:** 200 `{ columns, version }`; 404 `no-board` and 401 as before.
- **`PUT /api/board`:** body `{ columns, baseVersion }`. `baseVersion` is the version the client last saw; `0` means "I have no board on the server" (the first save, or the import of the old local board).
  - It matches the current version: the board is stored with the version raised by one. 200 `{ columns, version }` (the clean copy and the new version).
  - It does not match (the board has changed, or a board exists although `0` was sent): nothing is stored. 409 `{ code: "board-changed", message: "The board was changed somewhere else", columns, version }` with the current board and version.
  - `baseVersion` missing, not an integer, or negative: 400 `invalid-board`, nothing stored. 400 `invalid-board` and 413 for an invalid or too large board stay as they are. 401 as before.
  - **One step in the database:** the check and the write happen together (an update that only applies where the version still equals `baseVersion`; a create that fails on the primary key when a board exists), so two saves that start from the same version cannot both succeed.
  - A board that is missing although `baseVersion` is above 0 (it cannot be deleted, so this should not happen): 409 with `columns: null, version: 0`.
- **Layers:** `db/boardRepository` (`findBoard` returns the columns and version; `saveBoard(userId, columns, baseVersion)` returns `saved` with the new version, `conflict` with the current board, or `no-user`), `services/boardService` (validation first, then the save), `routes/board` (the status codes). `domain/board/validateBoard` is unchanged.

## Frontend changes
- `api/board.ts`: `getBoard` returns `{ kind: "board", columns, version }`; `saveBoard(columns, baseVersion, options)` returns `saved` with the new `version`, or `conflict` with the server's `columns` and `version` (a 409), or `rejected`, `signed-out`, `failed` as before.
- `store/boardSync.ts`:
  - remembers the version of the board it last loaded or saved (`baseline` and `version` move together);
  - sends it as `baseVersion`; the import of the old local board sends `0`, and a conflict there means someone created the board meanwhile, so the server's board is used and the local one is not uploaded;
  - on a conflict: the save state becomes `conflict`, saving and retries stop, and the server's board and version are kept aside;
  - `resolveConflict("load")`: shows the server's board and version, drops the local changes; `resolveConflict("keep")`: takes the server's version as the base and saves the local board at once (it can conflict again if the board changed again);
  - on `visibilitychange` to visible: if nothing is unsaved (no waiting, sending, failed, refused or conflicting change), fetch the board; if its version is newer, show it. If the user changed something while the answer was on its way, the answer is dropped. A failed fetch is ignored. A tab that is not the board page does nothing;
  - `confirmLeaveBoard` and the `beforeunload` message also cover `conflict` (the leave question gets the reason "This board was changed somewhere else and your latest changes are not saved."); `flushBoardSave` does not re-send a board that is in conflict.
- `BoardPage`: in the `conflict` state the status line is replaced by a message ("This board was changed in another tab or device. Your latest changes are not saved.") with the buttons "Load the latest" and "Keep my version", built with the design tokens. The message is announced (`role="alert"`).
- No change to the board itself, the columns, the tasks or the dragging.

## Error cases
- Conflict, then the user closes the tab: the browser's own message (the board is unsaved).
- Conflict, then "Keep my version" conflicts again (a third change): the message shows again with the newest board.
- The fetch on becoming visible fails or the session ended (401): nothing changes (a 401 goes through the usual session-ended path).
- Another device deletes nothing: boards are not deleted, so there is no "board gone" case beyond the 409 with `columns: null`, which "Load the latest" turns into the starting board.
- The same tab saves twice in a row: the second save uses the version the first one returned, so it does not conflict with itself.

## Acceptance criteria
1. `GET /api/board` returns `version`; `PUT` with the current `baseVersion` stores the board and returns the raised version.
2. `PUT` with an old `baseVersion` answers 409 with the current board and version and stores nothing.
3. Two simultaneous `PUT`s from the same version: exactly one is stored, the other gets 409 (tested against the real database).
4. The first save (`baseVersion` 0) creates the board; with `0` when a board exists it is a 409; a missing, negative or non-integer `baseVersion` is a 400.
5. A tab whose save is refused shows the message and the two buttons, stops saving and retrying, and asks before leaving.
6. "Load the latest" shows the server's board and drops the local changes; "Keep my version" saves the local board over it and shows "Saved".
7. A tab that becomes visible with nothing unsaved shows a newer board; with something unsaved it does nothing; a change made while the answer is on its way wins over the answer.
8. A save by the same tab never conflicts with its own earlier save.
9. `pnpm test`, lint, build and `pnpm check:deps` pass.

## Tests (written before the code)
- **Backend** (need the database): repository (version starts at 1; a matching save raises it by one; an old base gives `conflict` with the current board and stores nothing; `0` creates; `0` when a board exists is a conflict; two parallel saves from one version: one wins, one conflicts; unknown user); service and routes (200 with the new version, 409 body, 400 for a bad `baseVersion`, 401, the cleaned board still returned, two users separate, a deleted user).
- **Frontend api:** `getBoard` returns the version; `saveBoard` sends `baseVersion`, returns the new version, turns a 409 into `conflict` with the board and version, and keeps the other results.
- **`boardSync`** (fake timers, `fakeBoardApi` extended with versions): the base version is sent and updated after each save (two saves in a row do not conflict); a conflict stops saving and retries and sets the state; `resolveConflict` "load" and "keep" (and a second conflict); the import with `0` and a conflict there; the refresh when visible (newer version shown, same version left alone, not done while anything is unsaved including a conflict, dropped when the user changed meanwhile, a failed fetch ignored, nothing after `stopSync`); `confirmLeaveBoard` and `beforeunload` in conflict; `flushBoardSave` does not re-send in conflict.
- **`BoardPage`:** the conflict message and the two buttons, the buttons work, the message is announced.
- **Two tabs in headless Chrome against the real app and database:** two pages in one browser context, the first example above (the second tab refreshes when shown), a real conflict with both buttons, and the leave question during a conflict.

## Assumptions
- `baseVersion` is required: the frontend and the backend ship together, so there is no old client to keep working.
- A version is a plain counter per board, not a timestamp.
- Tabs find out about each other's changes only when they come into view or when they try to save.

## Out of scope
Automatic merging, live updates (polling, server push, `BroadcastChannel`), per-change history or undo, showing what changed, and boards shared between different users.
