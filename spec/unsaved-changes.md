# Spec: Ask before leaving with unsaved changes

Issue #54. Builds on `spec/boardsInDatabase.md` (saving) and `spec/landing-page.md` (the logo leads away from the board).

## Context
The board saves itself 0.8 seconds after the last change and retries after a failure (`frontend/src/store/boardSync.ts`). Leaving the board page already saves a waiting change (`endSync`), and signing out saves first (`NavBar`). When saving fails (server down, board refused, session ended) the user can still leave, sign out or close the tab, and the change is lost without a word. This feature asks first.

## Decisions (with the repository owner)
- Ask **only if saving fails**: on leaving, the app first tries to save the waiting change; it asks only if the changes still cannot be saved. No question in the normal case, because nothing would be lost.
- Ask for: links in the app (logo, Board link), Sign out, and closing or reloading the tab.
- Not for the browser back and forward buttons: React Router's `useBlocker` needs a data router, and the app uses `BrowserRouter` (and `MemoryRouter` in every test). Separate ticket if wanted.
- The question is the browser's own `window.confirm`; for the tab, the browser's own message.

## Current state (inspected)
- `boardSync.ts`: `isUnsaved()` (the store's `columns` is not the array last loaded or saved), `useBoardSaveState` (`idle`, `saving`, `saved`, `failed`, `rejected`), `flushBoardSave()`, `endSync()`, a `visibilitychange` handler that sends a waiting change with `keepalive`.
- `NavBar`: the logo (`Link to="/"`) and the Board `NavLink`; Sign out calls `flushBoardSave()` and then `logoutUser()`.
- The app uses `BrowserRouter` in `main.tsx`.

## User flow
1. The user changes the board. In the normal case it is saved a moment later and nothing else happens.
2. The server is down or refuses the board. The status line says "Could not save. Retrying…" or "This board could not be saved."
3. The user clicks the logo or the Board link. The app tries to save once more. If that works, the user leaves without a question. If not, the browser asks "Your latest changes could not be saved. Leave anyway?". Cancel keeps the user on the board; OK leaves (the changes are lost, as chosen).
4. The user clicks Sign out. Same, with the question "Your latest changes could not be saved. Sign out anyway?". Cancel sends no logout request and the user stays signed in; OK signs out.
5. The user closes or reloads the tab while saving is failing or the board is refused: the browser shows its own message ("Leave site? Changes you made may not be saved."). While a change only waits or is being sent, it does not ask, because the hidden-tab handler sends it with `keepalive`.

## Frontend changes
- `frontend/src/store/boardSync.ts`:
  - `hasUnsavedChanges(): boolean`: the same as `isUnsaved()`.
  - `confirmLeaveBoard(question: string): Promise<boolean>`: nothing unsaved, `true` at once without a question. Otherwise `await flushBoardSave()`; saved now, `true` without a question; still unsaved (failed, refused or the session ended), `window.confirm(question)` and return its answer.
  - A `beforeunload` listener added in `startSync` and removed in `stopListening`: it sets `preventDefault()` and `returnValue = ""` only when the board is unsaved and the save state is `failed` or `rejected`.
- `frontend/src/components/NavBar/NavBar.tsx`:
  - The logo and the Board link get an `onClick` guard (uses `useNavigate`). For a plain left click only (not with Ctrl, Cmd, Shift or Alt, not another mouse button): nothing unsaved, nothing happens (the link works as it does now); otherwise `preventDefault()`, `await confirmLeaveBoard("Your latest changes could not be saved. Leave anyway?")`, and `navigate(to)` only if the answer is `true`.
  - Sign out: `confirmLeaveBoard("Your latest changes could not be saved. Sign out anyway?")` replaces the plain `flushBoardSave()`; on `false` nothing else happens (no logout request, no error message).
- No other page needs a guard: nothing is unsaved once the board page has been left.
- No new styles, no new components.

## Error cases
- The save succeeds on the extra try: no question, the user leaves.
- The session ended (401) on the extra try: unsaved, so the question is asked.
- The user answers "leave anyway": the page goes away as before; `endSync` tries once more and the change may be lost.
- Nothing is unsaved (no board loaded, or already saved): no question anywhere.
- `window.confirm` is blocked by the browser: it returns `false`, so the user stays (nothing is lost).

## Acceptance criteria
1. With saving working, leaving by a link, signing out and closing the tab never ask.
2. With a change that cannot be saved, the logo and the Board link ask the leave question; Cancel keeps the user on the board; OK leaves.
3. With a change that cannot be saved, Sign out asks the sign out question; Cancel sends no logout request; OK signs out.
4. A waiting change that can be saved is saved first and does not ask.
5. A Ctrl-click, Cmd-click, Shift-click or middle click on a link is not intercepted.
6. The browser's own message appears on closing or reloading the tab only while the save state is `failed` or `rejected` and the board is unsaved; not while a change waits, and not after the sync has stopped.
7. `pnpm test`, lint, build and `pnpm check:deps` pass.

## Tests (written before the code)
- `boardSync.test`: `hasUnsavedChanges` (false after a load, true after a change, false once saved); `confirmLeaveBoard` (nothing unsaved: true, no question; a waiting change that saves: true, no question; a failing save, a refused board and an ended session: ask with the given text and return the answer, true and false); `beforeunload` (not prevented with nothing unsaved or while a change waits; prevented when `failed` and when `rejected`; not prevented after `stopSync`).
- `NavBar.test`: the logo and the Board link navigate without a question when nothing is unsaved; a waiting change that saves navigates without a question and is sent; with a failing save the logo asks, Cancel stays, OK leaves; a Ctrl-click is not intercepted; Sign out with a failing save asks, Cancel sends no logout request and does not call `onLoggedOut`, OK signs out (replaces "still signs out when saving fails").
- `App.test`: a board with a failing save, the logo clicked: Cancel keeps the board on screen, OK shows the landing page.
- In headless Chrome against the real app: make `PUT /api/board` fail, add a task, click the logo and Sign out (dismiss and accept), close the page with `runBeforeUnload`; and the same without the failure, where nothing asks.

## Assumptions
- The browser's own box is acceptable; its look differs per browser and cannot be styled.
- A user who answers "leave anyway" accepts losing the change.
- The save delay (0.8 s) and the retry timing do not change.

## Out of scope
The browser back and forward buttons (needs a data router), a dialog in the app's own style, a banner on the board (the status line already says "Could not save. Retrying…"), keeping the changes in localStorage as a backup, and changing the save delay or retries.
