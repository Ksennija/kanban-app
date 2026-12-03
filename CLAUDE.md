# App skeleton

A starting point for a web app with sign up, sign in and sign out, and nothing else. Copy it, rename it, and add the app's own pages and endpoints.

Language: TypeScript for both the frontend and the backend.

Tools: React (Vite) for the frontend, Node.js with Express and Prisma on PostgreSQL for the backend.

Folders: monorepo. `/frontend` is the frontend project and `/backend` the backend project.

Rules that stay true for every app made from it:

- The backend keeps its layers: `routes/` (HTTP only), `services/` (use cases), `domain/` (plain rules, no HTTP and no database), `db/` (the only code that talks to Postgres). `pnpm check:deps` enforces it.
- Frontend pages call `api/`, never the other way round. Colours, spacing and sizes come from the tokens in `frontend/src/styles/_tokens.scss`: no hex values and no inline styles in components.
- Every change comes with its tests.
