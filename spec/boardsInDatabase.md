# Spec: Boards in PostgreSQL

Issue #35. Follows the ADR on #21 (accounts in the database, boards in localStorage as the first revision).

## Context
Each signed-in user's board is saved in the browser's localStorage under `kanban-board:<email>`. It does not follow the user to another browser or device, clearing browser data deletes it, and anyone with access to the browser can read it. Sign up, sign in and sessions already use PostgreSQL. This feature stores the board in the same database, readable and changeable only by its owner.

## Current state (inspected)
- Frontend: `boardStore` (zustand with `persist`, `switchBoardUser(email)`), `BoardPage` awaits the switch, `boardStorageKey(email)`, `types/kanban.ts` (`ColumnType[]`, `Task`). Drag updates the store continuously during `onDragOver`; a snapshot restores it on cancel.
- Backend layers `routes/ services/ domain/ db/` (`pnpm check:deps`). `services/` does not exist yet. One rule limits `routes/importTransactions.ts` from importing `db/`; its comment says to widen it to all routes once routes get services.
- `requireAuth` puts the user in `req.session.userId`. `apiFetch` sends a 401 to the app, which shows the sign in page.
- The backend tests need a database; a throwaway Supabase project works (verified in #22).

## User flow
1. A signed-in user opens `/board`. The page shows "Loading…" while the board is fetched, then the board.
2. The user adds, edits, deletes and drags as before. About 0.8 seconds after the last change the board is saved to the server. A small status line shows "Saving…", then "Saved".
3. Reloading, or signing in from another browser or device, shows the same board.
4. A second user has their own board; neither sees the other's.
5. The first time a user opens the board after this feature, and the server has none: if this browser holds their old local board (`kanban-board:<email>`) it is uploaded once and used, otherwise they get the starting board. The local data is not deleted.

## Backend, API and data
- **Model:** `Board { userId String @id, columns Json, updatedAt DateTime @updatedAt }`, `userId` relates to `User` with cascade delete. One board per user. Row level security on, no policies (as in `lock_down_data_api`).
- **`GET /api/board`** (`requireAuth`): 200 `{ columns }`; 404 `{ code: "no-board", message }` when the user has none.
- **`PUT /api/board`** (`requireAuth`): body `{ columns }`; 200 `{ columns }` after saving (upsert); 400 `{ code: "invalid-board", message }` for a wrong shape or limits; 413 for a body over the limit (256 kb for this route); 401 without a session.
- The user id always comes from the session, never from the request.
- **Layers:** `domain/board/validateBoard.ts` (pure), `db/boardRepository.ts` (`findBoard`, `saveBoard`), `services/boardService.ts` (`loadBoard`, `replaceBoard`), `routes/board.ts` (HTTP only). A dependency-cruiser rule: routes do not import `db/`; added with the new `services/` folder.
- **Validation rules (domain):** `columns` is an array of at most 20 columns; each column `{ id, title, tasks }` with string `id` (1 to 100 characters) and `title` (1 to 200 characters after trimming; the saved title is the trimmed one), at most 500 tasks per column; each task `{ id, title }` with the same string rules; column ids unique, task ids unique across the board. Unknown fields are dropped, not stored.

## Frontend changes
- `api/board.ts`: `getBoard()` returns `{ kind: 'board', columns }`, `none` (404), `signed-out` (401) or `failed` (server or network); `saveBoard(columns)` returns `saved`, `rejected` (400 or 413, retrying cannot help), `signed-out` or `failed` (retry later). Nothing throws. Both use `apiFetch`.
- `boardStore`: remove `persist` and `switchBoardUser`. `loadBoard(email)` fetches, applies the one-time import (below), or falls back to `initialColumns`. A debounced save on every change to `columns` (about 800 ms), flushed when the tab becomes hidden. `saveState`: `saved`, `saving` or `failed`; a failed save retries with a delay and keeps the board in memory.
- `BoardPage`: Loading, then the board; a failed load shows "The board could not be loaded." and a **Try again** button; a status line "Saved", "Saving…" or "Could not save. Retrying…". The board is never shown before the load has finished, and a different user shows Loading again.
- **One-time import:** on a 404 from the server and a valid board under `kanban-board:<email>` in localStorage, `PUT` it and use it. Invalid or missing local data means the starting board. Local data is never deleted or modified.
- `boardStorageKey` stays for the import.

## Error cases
- Not signed in: `GET` and `PUT` answer 401; the app shows the sign in page (existing behaviour).
- Server or network down on load: "The board could not be loaded." with Try again; no fallback to localStorage.
- Server or network down on save: status "Could not save. Retrying…", the board stays on screen and in memory, retry with a delay; the next successful save sends the latest board.
- Invalid or oversized board (a bug or a tampered request): 400 or 413; the frontend shows "Could not save" and keeps retrying only for network and 5xx errors, not for 400 or 413.
- The same user in two tabs: was "last write wins" in this first version; now a save from an out-of-date copy is refused and the user chooses (`spec/two-tabs.md`).

## Acceptance criteria
1. `GET /api/board` and `PUT /api/board` answer 401 without a session.
2. A user can read and write only their own board; a test with two users proves neither sees the other's.
3. `PUT` with a valid board is stored and returned by `GET`; a second `PUT` replaces it.
4. A wrong shape, a title over the limit, duplicate ids or too many columns or tasks answers 400 and stores nothing.
5. A user without a board gets 404 from `GET`; the frontend shows the starting board.
6. After a change, the board is saved within about a second and survives a reload and a sign in from another browser context.
7. The old local board is imported once for a user without a server board, and local data stays untouched.
8. `pnpm check:deps` passes with the new rule; `pnpm test`, lint and build pass.

## Tests (written before the code)
- **Domain:** valid board; each rule broken (shape, types, empty and long titles, duplicates, too many columns and tasks); unknown fields dropped.
- **Repository and routes (need the database):** save and load, replace, cascade delete with the user, 401, 404, 400 and 413, two users separated, the id from the session only.
- **Frontend api:** mocked `fetch`: 200, 404, 401 through `apiFetch`, network error, 400.
- **Store:** load, 404 gives the starting board, import from localStorage (valid, invalid, missing, local data untouched), debounced save (one request after quick changes), `saved` and `failed` states, retry.
- **BoardPage:** Loading, the board after the load, error with Try again, status line, a different user shows Loading again.
- **End to end (real database, headless Chrome):** the flow above, including a second browser context and a second user.

## Assumptions
- One board per user; the whole board is saved in one request. A board is a few kilobytes.
- No offline mode. (Last write wins was the first version's rule; conflict detection came with `spec/two-tabs.md`.)
- The existing rate limit and session behaviour are unchanged.

## Out of scope
Several boards per user, sharing boards, real-time sync between tabs or users, conflict detection, offline mode, normalised column and task tables, deploying to Render.
