# Kanban

A Trello-like kanban board. A user signs up and signs in, then sees a board with columns and task cards: add, edit and delete tasks, drag a task within or between columns, drag a column. The board is saved in the browser's localStorage, one board per user (key from the signed-in email). Boards are not stored in the database yet. PostgreSQL holds only users and sessions.

It grew from an app skeleton (sign up, sign in, sign out, sessions), so the structure and rules below come from it.

Language: TypeScript for both the frontend and the backend.

Tools: React (Vite) for the frontend, Node.js with Express and Prisma on PostgreSQL for the backend.

Folders: monorepo. `/frontend` is the frontend project and `/backend` the backend project.

Rules that stay true for every app made from it:

- The backend keeps its layers: `routes/` (HTTP only), `services/` (use cases), `domain/` (plain rules, no HTTP and no database), `db/` (the only code that talks to Postgres). `pnpm check:deps` enforces it.
- Frontend pages call `api/`, never the other way round. Colours, spacing and sizes come from the tokens in `frontend/src/styles/_tokens.scss`: no hex values and no inline styles in components.
- Every change comes with its tests.
