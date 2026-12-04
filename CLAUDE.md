# Kanban

A Trello-like kanban board. A user signs up and signs in, then sees a board with columns and task cards: add, edit and delete tasks, drag a task within or between columns, drag a column. Each user's board is stored in PostgreSQL (one JSON board per user, `GET`/`PUT /api/board`, saved a moment after the last change; every save says which version of the board it started from, and the server refuses a save from an out-of-date copy with a 409, so two tabs cannot silently overwrite each other). A board an earlier version kept in the browser's localStorage is uploaded once and left untouched. Nothing else is shared between users: the user always comes from the session, never from the request.

It grew from an app skeleton (sign up, sign in, sign out, sessions), so the structure and rules below come from it.

Language: TypeScript for both the frontend and the backend.

Tools: React (Vite) for the frontend, Node.js with Express and Prisma on PostgreSQL for the backend.

Folders: monorepo. `/frontend` is the frontend project and `/backend` the backend project.

Rules that stay true for every app made from it:

- The backend keeps its layers: `routes/` (HTTP only), `services/` (use cases), `domain/` (plain rules, no HTTP and no database), `db/` (the only code that talks to Postgres). `pnpm check:deps` enforces it.
- Frontend pages call `api/`, never the other way round. Colours, spacing and sizes come from the tokens in `frontend/src/styles/_tokens.scss`: no hex values and no inline styles in components.
- Every change comes with its tests.
