# Spec: Dark mode

Issue #56. Colour concept: `spec/designTokensSpec.md` (indigo).

## Context
The app has one theme, light indigo. Every colour in the components already comes from a token in `frontend/src/styles/_tokens.scss` (there are no hex values outside that file), so a dark theme is mostly a second set of token values. The static design templates in `frontend/design/` have their own colours and are not part of the app.

## Decisions (with the repository owner)
- **Switching:** the app starts in the theme the device or browser prefers (`prefers-color-scheme`). A button in the navigation bar switches between light and dark. The choice is remembered in this browser and wins over the device setting from then on.
- **Look:** deep indigo-tinted: dark blue-violet backgrounds and greys tinted toward the light theme's hue, with a lighter indigo accent, so both themes feel like one app.

## Current state (inspected)
- All colours are tokens on `:root` (`--ink`, `--bg`, `--surface`, `--line`, `--brand*`, `--column-bg`, `--soft`, the reds, the glass and gradient tokens, `--backdrop`, `--focus-ring`) and three shadows (`--shadow-card`, `--shadow-task`, `--shadow-popover`, `--shadow-button`). Spacing, radii and type are not affected.
- 13 rules use `color: var(--surface)` for text that sits on a brand-coloured background (the buttons, the logo, the Add button, the closing banner). In dark mode `--surface` is dark, so these would turn dark on dark.
- `NavBar` has the logo and the actions area (Sign up and Sign in, or Sign out). The sign in and sign up pages have no navigation bar.
- `index.html` has no script; `localStorage` is used only for the old board import.

## User flow
1. A visitor opens the app. If the device prefers dark, the app is dark from the first paint; otherwise light. Nothing flashes.
2. A "Dark mode" button in the navigation bar (a moon in light, a sun in dark) switches the theme at once on every page. The choice is saved in this browser.
3. On a later visit the saved choice is used, even when it differs from the device setting. If nothing is saved, the app follows the device again, including when the device changes between light and dark while the page is open.
4. The sign in and sign up pages have no navigation bar and no button; they use the saved or device theme.

## Frontend changes
- **Tokens** (`_tokens.scss`): `:root` stays the light theme. A second block `:root[data-theme="dark"]` overrides the colour tokens and the four shadows and sets `color-scheme: dark`, so native inputs, scrollbars and the page background follow. The values are written once, there is no second copy for the device setting (see the script below).
- **New token `--on-accent`**: the colour of text and icons on `--brand` and `--gradient-brand`. Light: white. Dark: a dark indigo, so the text on the lighter dark-theme accent keeps its contrast. The 13 `color: var(--surface)` rules that sit on a brand background use it instead.
- **Dark values:** chosen with a contrast check and written in `spec/designTokensSpec.md` next to the light ones. Rules the values must meet: body text (`--ink`) and secondary text (`--muted-strong`) at least 4.5:1 on `--bg`, `--surface`, `--column-bg` and `--soft`; `--brand` as text or a link at least 4.5:1 on `--bg` and `--surface`; `--on-accent` at least 4.5:1 on `--brand` and on both ends of `--gradient-brand`; `--red-text` at least 4.5:1 on `--red-soft`; the card (`--surface`) is lighter than its column (`--column-bg`), which is lighter than the page (`--bg`), so the layers still read.
- **No flash:** an inline script in `index.html`, before the app loads, sets `data-theme` on `<html>` from the saved choice (`localStorage` key `kanban-theme`, `"light"` or `"dark"`), else from `matchMedia("(prefers-color-scheme: dark)")`. It never throws (`localStorage` can be blocked).
- **`frontend/src/utils/theme.ts`** (pure): `type Theme = "light" | "dark"`, `resolveTheme(saved, prefersDark)` (a valid saved value wins, anything else follows the device), `otherTheme(theme)`.
- **`frontend/src/components/ThemeToggle/ThemeToggle.tsx`** (+ `.module.scss`, `.test.tsx`): a button with the accessible name "Dark mode" and `aria-pressed` (true in dark); the moon or sun is `aria-hidden`. It reads the theme from `<html data-theme>`, switches it, and saves the choice (reads and writes wrapped so a blocked `localStorage` only means the choice is not remembered). While nothing is saved it follows device changes.
- **`NavBar`**: the toggle sits in the actions area, in both the signed-in and signed-out bar, and in the phone menu. In the phone menu it is a full-width button with the words "Dark mode" next to the icon (on a wide screen only the icon shows); the accessible name is "Dark mode" either way.
- No change to spacing, radii, type or layout. The static templates in `frontend/design/` are left as they are.

## Error cases
- `localStorage` blocked or full: the theme still switches for this visit; it is just not remembered. No error is shown.
- A saved value that is neither `"light"` nor `"dark"` (edited by hand): ignored, the device setting is used.
- JavaScript off: the app does not run at all, so there is nothing to theme.
- A browser without `matchMedia`: light.

## Acceptance criteria
1. The device prefers dark and nothing is saved: the page loads with `data-theme="dark"` before the app renders. Otherwise light.
2. The button switches the theme at once on every page, saves the choice, and the saved choice wins over the device on the next visit.
3. With nothing saved the theme follows the device when it changes while the page is open; once the user has chosen, it no longer does.
4. Every text and background pair listed above meets 4.5:1 in both themes (checked by a test on the token file).
5. No hex values and no inline styles in components; text on the brand colour uses `--on-accent`.
6. The landing, sign in, sign up, board, not found and signed-in landing pages look right in both themes at 1280px and 390px, in headless Chrome.
7. `pnpm test`, lint, build and `pnpm check:deps` pass.

## Tests (written before the code)
- `utils/theme.test`: `resolveTheme` (a saved dark or light wins over the device; no saved value follows the device; an invalid saved value follows the device; `otherTheme`).
- `ThemeToggle.test`: name and `aria-pressed` follow the theme; a click switches `data-theme` and saves the choice; the choice survives remounting; a blocked `localStorage` still switches; with nothing saved it follows a device change, and after a choice it does not; the icon is hidden from assistive technology.
- `index.html` script test: the inline script is read from the file and run against a fake `document`, `localStorage` and `matchMedia`: saved dark, saved light, nothing saved with a dark device and a light device, an invalid value, a throwing `localStorage`, no `matchMedia`.
- `NavBar.test`: the toggle is in the signed-in bar, the signed-out bar and the menu.
- Token contrast test (reads `_tokens.scss`): the pairs in the rules above, in both themes; plus every `--on-accent` use: no `color: var(--surface)` on a brand background is left in the styles.
- In headless Chrome: emulate a dark and a light device, check `data-theme` at first paint, switch with the button, reload, and take screenshots of every page in both themes.

## Assumptions
- One saved key per browser, not per user (the sign in and sign up pages need it before anyone is signed in).
- The theme is not stored on the server.
- Only two themes; no "system" option in the button (the device setting is the starting point until the user chooses).

## Out of scope
A "system" third state in the button, saving the theme per account, themed static templates in `frontend/design/`, theming the favicon, and a transition animation between themes.
