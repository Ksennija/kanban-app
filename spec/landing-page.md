# Spec: Landing page at /

Issue #51. Template: `frontend/design/landing.html` (merged in PR #50).

## Context
`/` currently sends a signed-out visitor straight to the sign in page. The landing page template says what the app is and offers sign up and sign in. This feature makes it the page at `/` for visitors who are not signed in.

## Current state (inspected)
- `App.tsx`: signed out, `/` is `<Navigate to="/signin" replace />`; signed in, `/`, `/signin` and `/signup` are redirects to `/board`. The navigation bar is shown on every signed-out page except `/signin` and `/signup`.
- `NavBar` (signed out) has the logo as a link to `/`, and the links "Sign up" and "Sign in". The sign in and sign up pages link their logo to `/`.
- One test depends on `/` going to sign in: `App.test` "shows the sign in page at / and at /signin when signed out, with no navigation bar".

## User flow
1. A visitor who is not signed in opens `/` and sees the landing page under the navigation bar. A visitor on any page can click the logo and arrive here.
2. "Get started" and "Create an account" lead to `/signup`; the secondary button leads to `/signin`.
3. A signed-in user opening `/` is redirected to `/board` (unchanged), so the landing page is never shown to them.
4. Signing out lands on the sign in page as before (the URL is `/board`, which redirects there).

## Frontend changes
- New page `frontend/src/pages/LandingPage.tsx` with `LandingPage.module.scss` and `LandingPage.test.tsx`. It renders one `main` with: the hero (label, the one `h1` "Organise your work, one card at a time.", the text, the two buttons, and a small picture of a board), the three features, and the closing call to action.
- The template's own header is **not** copied: the app's `NavBar` already provides the logo, "Sign up" and "Sign in".
- The picture of a board is static markup (columns and cards as plain elements, `role="img"` with a text description), not the real `Board` component. It has no store and no network access.
- Links use React Router `Link`. To avoid two links with the same name on one page, the buttons are named differently from the navigation: "Get started" (to `/signup`), "I already have an account" (to `/signin`), "Create an account" (to `/signup`).
- `App.tsx`: signed out, `/` renders `<LandingPage />` instead of the redirect. Nothing else in the routes changes.
- Styles: tokens only (colours, spacing, radii, shadows `--shadow-task` and `--shadow-card`, `--column-bg`, `--gradient-hero`, `--gradient-brand`, `--surface-glass`, `--on-brand`), the breakpoints `$bp-md` (700px) and `$bp-sm` (430px). No hex values and no inline styles.
- The icons on the feature cards are decorative (`aria-hidden`).

## Error cases
- Session check fails or is still loading: the app shows "Loading…" as today, then the landing page for a visitor.
- Unknown address: the not-found page, as before.
- A signed-in user's session ends while on `/board`: sign in page with the notice, as before (not the landing page).

## Acceptance criteria
1. Signed out, `/` shows the landing page: one `h1`, one `main`, the navigation bar, no sign out button.
2. The three buttons lead to `/signup`, `/signin` and `/signup`; the navigation bar's links still work; the logo leads to `/`.
3. Signed in, `/`, `/signin` and `/signup` still go to `/board`.
4. `/signin`, `/signup`, `/board` (signed out goes to sign in) and unknown addresses behave as before.
5. No hex values or inline styles in the new files; it looks like the template at 1280px and 390px, with no horizontal scroll.
6. `pnpm test`, lint, build and `pnpm check:deps` pass.

## Tests (written before the code)
- `LandingPage.test`: one `h1` with the headline; one `main`; the three feature headings; the picture has its text description; the three links with their names and `href`s; no two links share a name; decorative icons are hidden from assistive technology.
- `App.test`: signed out, `/` shows the landing page with the navigation bar (replaces the old "sign in page at /" expectation, which keeps its `/signin` half); a click on "Get started" shows the sign up page; a click on "I already have an account" shows the sign in page; the logo on the sign in page leads back to the landing page; signed in, `/` still shows the board.
- Existing tests keep passing: `/signin`, `/signup`, `/board`, unknown address, session ended.
- By eye in headless Chrome at 1280px and 390px, against the template.

## Assumptions
- The landing page is for visitors only; a signed-in user goes straight to the board.
- The text of the template is used as it is, in English like the rest of the app.
- No new image files: the picture of the board is plain markup.

## Out of scope
A separate marketing site, analytics, a cookie banner, translations, a page for signed-in users at `/`, changing the navigation bar, and the page title (it stays "Kanban" for the whole app).
