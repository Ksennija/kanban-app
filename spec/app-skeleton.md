# Spec: Combine the board with the app skeleton

## Context
This repository holds the kanban board: a single npm project with no backend and no sign in, saving to the browser's localStorage under one fixed key, so everyone using the same browser shares one board. `~/Documents/ReDI-School/app-skeleton` is a local git repo (one commit, no remote) with the authorization part of an app: a pnpm workspace with `backend/` (Express, Prisma, PostgreSQL; sign up, sign in, sign out, sessions) and `frontend/` (React 19, React Router, design tokens, Jest + Testing Library, oxlint). The goal is one app in this repository: the board, shown only to a signed-in user.

Decisions made with the repository owner:
- This repository (`Ksennija/kanban-app`) is the home; its history and pull requests are kept.
- Board data stays in localStorage for now, with a key per signed-in user. Storing boards in PostgreSQL is a separate, later ticket.

## Current state (inspected)
- Skeleton frontend: `App.tsx` decides the session (`GET /api/me`) and routes: signed out sees `/signin` and `/signup`, signed in sees `/home` wrapped in `AuthenticatedLayout` (the `main` landmark and "Logged in as ..."). `NavBar` has `PRIVATE_LINKS = [{ to: "/home", label: "Home" }]`.
- `GET /api/me` returns only `{ email }`, no user id.
- Skeleton rules (`CLAUDE.md`): backend layers `routes/ services/ domain/ db/` enforced by `pnpm check:deps`; frontend colours, spacing and sizes come from `frontend/src/styles/_tokens.scss` (no hex values, no inline styles in components); every change comes with its tests.
- Kanban: ESLint, a node-environment Jest (30 tests for `moveTaskInColumns` and `moveColumnInColumns`), the React Compiler plugin, Sass variables with hex colours, its own breakpoints (640 and 1024) and mixins (`respond-from`, `hover-device`), and leftover Vite template styles (`index.css`, `App.css`).
- zustand 5 `persist` exposes `setOptions` and `rehydrate`, so one store can switch to another storage key at runtime.
- Docker is not installed on the development machine. Signing in locally needs a PostgreSQL: Docker, or a free hosted one on Supabase. The board itself does not use the database.

## Delivery
Three pull requests, each leaving a working app, under one GitHub issue. Tests are written before the code, as in the earlier features.

1. **PR 1, monorepo move (no behaviour change):** move the app into `frontend/` with `git mv` (history kept), add the root `package.json` and `pnpm-workspace.yaml`, switch from npm to pnpm, move `docs/specs/` into `spec/`, merge `.gitignore`.
2. **PR 2, skeleton in, board behind the sign in:** bring in the skeleton's backend, Docker, Render and dependency-check files, `CLAUDE.md` and its frontend; move the board into the skeleton's folders; route `/board`; restyle with tokens; rename the app.
3. **PR 3, per-user board in localStorage:** key per user, store switch, tests.

## User flow
1. A signed-out visitor opening `/board` (or `/`) is sent to sign in. After signing in they land on the board.
2. The signed-in user sees the navigation bar with a "Board" link, "Logged in as ...", and the board, with the add, edit, delete, reorder and move behaviour it has today, on desktop and phone.
3. The board is saved in the browser under a key for that user. Reloading keeps it.
4. Signing out, then signing in as a second user in the same browser shows a clean starting board, not the first user's. Signing back in as the first user shows their own board again.

## Frontend changes
- **Folders (the skeleton's conventions):** `frontend/src/components/{Board,Column,TaskCard}/` (each with its `.module.scss` and a test), `frontend/src/store/boardStore.ts`, `frontend/src/utils/{moveTask,moveColumn,boardStorage}.ts` with tests, `frontend/src/types/kanban.ts`, `frontend/src/pages/BoardPage.tsx`.
- **Routing:** `HomePage` is replaced by `BoardPage` at `/board`. The redirects for `/`, `/signin` and `/signup` (signed in) go to `/board`; `/board` signed out goes to `/signin`. `PRIVATE_LINKS` becomes `[{ to: "/board", label: "Board" }]`. `BoardPage` renders inside `AuthenticatedLayout` with a `PageHeader` ("Board"). `App` passes the signed-in user to `BoardPage`.
- **Dependencies:** add `zustand` and `@dnd-kit/react`. Drop the React Compiler plugin, ESLint and the template styles (`index.css`, `App.css`, `globals.scss`): the skeleton's oxlint and `main.scss` replace them.
- **Styling:** map the kanban Sass variables to tokens (`--bg`, `--surface`, `--line`, `--ink`, `--space-N`, `--radius-*`, `--shadow-card`). The column background is not a token yet, so add one to `_tokens.scss` and document it in `spec/designTokensSpec.md`. Replace the kanban breakpoints with the skeleton's (`$bp-md`, 700px). Port `hover-device` into the skeleton's `_mixins.scss`. Heights account for the nav bar and the signed-in bar. The board uses the page width instead of the old 1126px container. No hex values and no inline styles in components.
- **Dependency rules:** add a rule that `frontend/src/utils` stays pure (no React, no `api/`), in the same commit as the folder, as the skeleton's comment requires.
- **Renaming:** `APP_NAME` ("Kanban"), the `<title>`, package names, Render service names (the rewrite destination depends on the service name), the database name in `docker-compose.yml` and `backend/.env.example`, the README and `CLAUDE.md`.

## Data / store changes
- No backend, database or API change. `GET /api/me` stays as it is.
- `boardStorageKey(email)` returns `kanban-board:<email trimmed and lower-cased>`.
- The store exports `initialColumns`. Switching user means: reset `columns` to `initialColumns`, call `persist.setOptions({ name: key })`, then `persist.rehydrate()`. The reset is required so a second user with no saved data does not inherit the first user's in-memory board.
- `BoardPage` switches the store to the signed-in user's key before the board is shown.
- Saved data shape is unchanged. Data saved under the old fixed key `kanban-board` is not migrated.

## Error and edge cases
- Session ended while on the board (a 401 elsewhere): the existing skeleton behaviour sends the user to sign in with a notice; the board is not shown.
- Corrupt or missing saved data for a user: start from `initialColumns`.
- Email casing or surrounding spaces: normalised in the key, so the same account always maps to the same board.
- `localStorage` unavailable (private mode): the board still works in memory, as `persist` already tolerates this.
- Rapid sign out and sign in as someone else: the store resets before the new user's board is shown.
- Two tabs, same user: both read and write the same key (unchanged behaviour).

## Acceptance criteria
- `/board` requires a signed-in user and shows the board; signed out is redirected to sign in.
- Everything the board did before still works: add, edit, delete, reorder and move tasks, move columns, on desktop and phone.
- Two accounts in one browser each see only their own board, and a user's board survives sign out and sign in.
- `pnpm test` (frontend and backend), `pnpm check:deps`, `pnpm build` and lint pass after each pull request.
- No backend source file is changed.

## Tests
- **PR 1:** the existing 30 util tests pass unchanged under `frontend/`.
- **PR 2:** `BoardPage.test` (renders the three columns for a signed-in user); updated `App.test` and `NavBar.test` for `/board`; the skeleton's own tests keep passing.
- **PR 3 (written first):** `boardStorageKey` tests (casing, spaces); store tests with jsdom `localStorage` (user A adds a task; switching to user B shows the initial board; switching back to A shows A's task; corrupt saved data falls back to the initial board); component tests for add, edit and delete in the board.
- **Not automated:** drag interactions and the phone layout, checked in headless Chrome with a sign-in step, as in the earlier features.
- **Manual end to end** (needs a database): sign up, board, reload, sign out, second user, back to the first.

## Assumptions
- The skeleton's backend and auth flow are used as they are.
- Using the (normalised) email in the storage key is acceptable; it only exists in the user's own browser.
- Dropping ESLint and the React Compiler in favour of the skeleton's tooling is acceptable.
- The skeleton's design tokens replace the kanban greys. The colour concept is changed from the skeleton's green to indigo (`--brand` `#5a45b5`), see `spec/designTokensSpec.md`.
- A free Supabase database (or Docker) is available for running sign in locally.

## Out of scope
- Storing boards in PostgreSQL (Prisma models, API routes, saving on drop): a separate, larger ticket.
- Backend changes, including adding a user id to `/api/me`.
- Sharing boards between users; migrating old localStorage data.
- Deploying to Render (the configuration is renamed, not deployed).
- New board features.
