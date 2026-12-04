# Spec: Landing page at /

Issue #51. Template: `frontend/design/landing.html` (merged in PR #50).

## Context
`/` currently sends a signed-out visitor straight to the sign in page. The landing page template says what the app is and offers sign up and sign in. This feature makes it the page at `/`. It is shown to everyone, so the logo in the navigation bar always leads to it. (First version: visitors only, signed-in users went to the board. Changed because the logo of a signed-in user could not reach it.)

## Current state (inspected)
- `App.tsx`: signed out, `/` is `<Navigate to="/signin" replace />`; signed in, `/`, `/signin` and `/signup` are redirects to `/board`. The navigation bar is shown on every signed-out page except `/signin` and `/signup`.
- `NavBar` (signed out) has the logo as a link to `/`, and the links "Sign up" and "Sign in". The sign in and sign up pages link their logo to `/`.
- One test depends on `/` going to sign in: `App.test` "shows the sign in page at / and at /signin when signed out, with no navigation bar".

## User flow
1. A visitor who is not signed in opens `/` and sees the landing page under the navigation bar. A visitor on any page can click the logo and arrive here.
2. "Get started" and "Create an account" lead to `/signup`; the secondary button leads to `/signin`.
3. A signed-in user opening `/`, or clicking the logo, sees the same landing page under their navigation bar (Board link, Sign out). Instead of the sign up and sign in buttons it has one button, "Go to the board", and the closing banner says "Your board is waiting" with the button "Open your board". `/signin` and `/signup` still send a signed-in user to `/board`.
4. Signing out lands on the sign in page as before (the URL is `/board`, which redirects there).

## Frontend changes
- New page `frontend/src/pages/LandingPage.tsx` with `LandingPage.module.scss` and `LandingPage.test.tsx`. It renders one `main` with: the hero (label, the one `h1` "Organise your work, one card at a time.", the text, the two buttons, and a small picture of a board), the three features, and the closing call to action.
- The template's own header is **not** copied: the app's `NavBar` already provides the logo, "Sign up" and "Sign in".
- The picture of a board is static markup (columns and cards as plain elements, `role="img"` with a text description), not the real `Board` component. It has no store and no network access.
- Links use React Router `Link`. To avoid two links with the same name on one page, the buttons are named differently from the navigation: "Get started" (to `/signup`), "I already have an account" (to `/signin`), "Create an account" (to `/signup`).
- `App.tsx`: `/` renders `<LandingPage />` for a signed-out visitor (instead of the redirect) and `<LandingPage signedIn />` for a signed-in user (instead of the redirect to `/board`). The signed-in page has no "Logged in as" bar and is not wrapped in `AuthenticatedLayout`, because the page brings its own `main`; the navigation bar already shows Sign out. `/signin` and `/signup` keep redirecting a signed-in user to `/board`.
- `LandingPage` takes `signedIn` (default false). When true: the hero has one link, "Go to the board" (to `/board`), and the closing banner has the heading "Your board is waiting", the text "Pick up where you left off." and the link "Open your board" (to `/board`). Everything else is the same, and no two links on the page share a name.
- **Leaving the board keeps the last change.** The logo now lets a signed-in user leave `/board` for `/`, so `BoardPage` saves a change that is still waiting when it goes away (`endSync` in `boardSync`: save, then stop; it leaves a newer sync alone). It does this only when the page goes away, never when the user prop changes, so one user's change can never be sent with another user's session.
- Styles: tokens only (colours, spacing, radii, shadows `--shadow-task` and `--shadow-card`, `--column-bg`, `--gradient-hero`, `--gradient-brand`, `--surface-glass`, `--on-brand`), the breakpoints `$bp-md` (700px) and `$bp-sm` (430px). No hex values and no inline styles.
- The icons on the feature cards are decorative (`aria-hidden`).

## Error cases
- Session check fails or is still loading: the app shows "Loading…" as today, then the landing page for a visitor.
- Unknown address: the not-found page, as before.
- A signed-in user's session ends while on `/board`: sign in page with the notice, as before (not the landing page).

## Acceptance criteria
1. Signed out, `/` shows the landing page: one `h1`, one `main`, the navigation bar, no sign out button.
2. The three buttons lead to `/signup`, `/signin` and `/signup`; the navigation bar's links still work; the logo leads to `/`.
3. Signed in, `/` shows the landing page with "Go to the board" and "Open your board" and no sign up or sign in button; `/signin` and `/signup` still go to `/board`. The logo leads to the landing page in both states.
4. `/signin`, `/signup`, `/board` (signed out goes to sign in) and unknown addresses behave as before.
5. No hex values or inline styles in the new files; it looks like the template at 1280px and 390px, with no horizontal scroll.
6. `pnpm test`, lint, build and `pnpm check:deps` pass.

## Tests (written before the code)
- `LandingPage.test`: one `h1` with the headline; one `main`; the three feature headings; the picture has its text description; the three links with their names and `href`s; no two links share a name; decorative icons are hidden from assistive technology.
- `App.test`: signed out, `/` shows the landing page with the navigation bar (replaces the old "sign in page at /" expectation, which keeps its `/signin` half); a click on "Get started" shows the sign up page; a click on "I already have an account" shows the sign in page; the logo on the sign in page leads back to the landing page; signed in, `/` still shows the board.
- Signed in (`App.test`): `/` shows the landing page with the navigation bar, "Go to the board" and "Open your board", and none of the sign up or sign in buttons; the logo on `/board` leads to it and "Go to the board" leads back; `/signin` and `/signup` still show the board. `LandingPage.test`: the `signedIn` variant's headline, links and unique names. `BoardPage.test` and `boardSync.test`: leaving the page saves a waiting change at once, a change of user does not send the previous user's change, and `endSync` leaves a newer sync alone.
- Existing tests keep passing: `/signin`, `/signup`, `/board`, unknown address, session ended.
- By eye in headless Chrome at 1280px and 390px, against the template.

## Assumptions
- The landing page is for everyone. A signed-in user reaches it through the logo and gets one button back to the board.
- The text of the template is used as it is, in English like the rest of the app.
- No new image files: the picture of the board is plain markup.

## Out of scope
A separate marketing site, analytics, a cookie banner, translations, changing the navigation bar, and the page title (it stays "Kanban" for the whole app).
