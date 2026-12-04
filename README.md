# Kanban

A Trello-like kanban board with sign up and sign in.

- Add, edit and delete tasks; drag a task within or between columns; drag a column. Works on a phone (swipe between columns) and on a desktop.
- A user signs up and signs in, then opens the board at `/board`. A signed-out visitor is sent to sign in.
- Each user's board is stored in the database, so it follows them to another browser or device, and only they can read or change it. Changes are saved a moment after the last one (the line above the board says Saving…, Saved, or that saving is being retried). With the same board open in two tabs or on two devices, a tab that comes back into view shows the latest board, and a save from an out-of-date tab is not allowed to overwrite the other change: the tab asks whether to load the latest or keep its own version.
- A board kept in this browser by an earlier version (in localStorage) is uploaded once, the first time its user opens the board after the server has none. It is never deleted.

## What is in it

- **Backend** (`backend/`): Node.js, Express, TypeScript, Prisma on PostgreSQL.
  - `POST /api/register`, `POST /api/login`, `POST /api/logout`, `GET /api/me`
  - `GET /api/board` and `PUT /api/board`: the signed-in user's board (columns with tasks) and its version, checked by `domain/board/validateBoard` before it is saved. The user always comes from the session. A save says which version it started from; if the board has changed since (another tab or device) the server answers 409 with the current board instead of overwriting it.
  - Passwords hashed with bcrypt, sessions stored in the database, a rate limit on login and register, `requireAuth` middleware for protected routes, `helmet`, graceful shutdown and startup warnings
  - Tables: `User`, `session` and `Board` (one JSON board per user with a version number, deleted with the user)
- **Frontend** (`frontend/`): React, TypeScript, Vite, SCSS modules with design tokens, Zustand, dnd-kit, Jest and Testing Library.
  - Sign in and sign up pages, a not-found page, a navigation bar, a signed-in layout and the board page at `/board`
- **Specs** (`spec/`): feature specs, the design token spec and the test cases.
- **Tooling:** `pnpm check:deps` (layer rules in `.dependency-cruiser.cjs`), `docker-compose.yml` for a local database, `render.yaml` for deploying on Render.

## Before you start

You need **Node.js 22 or newer**, **pnpm** (this is a pnpm workspace) and **a PostgreSQL database**: Docker on your computer, or a free hosted one on Supabase.

### Getting a database

**Docker:** install Docker Desktop, then from the repository root run `docker compose up -d`. It creates the database `kanban` with the user and password `kanban`, so in `backend/.env` use:

```
DATABASE_URL="postgresql://kanban:kanban@localhost:5432/kanban"
```

The first start also creates two empty roles (`anon` and `authenticated`, from `docker/init-roles.sql`) that the Supabase-style migration mentions. Stop it with `docker compose down` (add `-v` to delete the data).

**Supabase:** create a free project at <https://supabase.com>, click **Connect**, choose **Session pooler** (port `5432`, host contains `pooler.supabase.com`, user `postgres.<project-ref>`) and copy the string. Replace `[YOUR-PASSWORD]` by your password (URL-encode characters like `@`). Do not use the direct host (`db.<project-ref>.supabase.co`, IPv6 only) or the transaction pooler (port 6543). Create the tables with `pnpm --filter backend exec prisma migrate deploy` instead of `prisma:migrate`.

The backend tests write throwaway users to the database, so do not point them at a database whose data you care about.

## Setup

```bash
pnpm install                          # installs both projects and runs `prisma generate`
cp backend/.env.example backend/.env  # then edit it
pnpm --filter backend prisma:migrate  # creates the tables (with Supabase: migrate deploy)
pnpm dev                              # starts the frontend and backend together
```

In `backend/.env` set `DATABASE_URL` and `SESSION_SECRET` (a long random string: `openssl rand -hex 32`). The other settings are optional and explained in `backend/.env.example`.

With `NODE_ENV=production` the session cookie is `secure`. Behind a proxy that ends HTTPS, set `TRUST_PROXY` to the number of proxies in front of the backend (for example `1`), or a login answers 200 but no cookie is stored.

## Running

- Backend: <http://localhost:3000> (change with `PORT`)
- Frontend: <http://localhost:5173>. Vite proxies `/api` to the backend.

**How to know it worked:** the terminal shows `[frontend]` with the Vite address and `[backend]` with `Backend listening on http://localhost:3000`. In the browser you see the sign in page. Sign up, sign in with the same account, and you land on the board with `Logged in as <your email>` and a **Sign out** button. Add a task and wait for **Saved**. Reload: you stay signed in and the board is still there.

If sign in says "Something went wrong", check the `[backend]` lines: a wrong `DATABASE_URL` is the usual cause. `getaddrinfo ENOTFOUND db.<project-ref>.supabase.co` means the network has no IPv6: use the Session pooler string.

## Commands

- `pnpm test`: the tests of both projects (the backend tests need the database)
- `pnpm build`: build both projects
- `pnpm lint`: lint the frontend
- `pnpm check:deps`: check the dependency rules

## Deploying on Render

`render.yaml` describes the backend (Web Service, `kanban-app-api`) and the frontend (Static Site, `kanban-app-web`). A rewrite rule passes `/api/*` on to the backend so the session cookie stays on one address. In Render choose **New**, then **Blueprint**, pick the repository, and paste the session pooler string as `DATABASE_URL`. When the backend is live, check that its address is the destination of the `/api/*` rule in `render.yaml` (Render may add a suffix to the name), and change it if not. Every deploy runs `prisma migrate deploy`.
